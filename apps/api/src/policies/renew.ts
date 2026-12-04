import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { isValidDay, renewalDates } from "@cm/shared";
import { fail, isUuid, notFound, validationError } from "../http";
import { POLICY_INCLUDE, dayOf, toPolicyDto } from "./dto";

const blank = (v: unknown) => (v === "" || v === null ? undefined : v);
const day = z.preprocess(
  blank,
  z.string().refine(isValidDay, { message: "Enter a valid date" }).optional(),
);
const bodySchema = z.object({ startDate: day, endDate: day, dueDate: day });

class AlreadyRenewed extends Error {}

const asDate = (d: string) => new Date(`${d}T00:00:00.000Z`);

export function registerRenewRoute(app: FastifyInstance, db: PrismaClient): void {
  app.post("/api/policies/:id/renew", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const parsed = bodySchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(reply, parsed.error);
    const given = parsed.data;

    try {
      const created = await db.$transaction(async (tx) => {
        // Lock the old policy so two simultaneous renew taps cannot both pass the check below.
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM policies WHERE id = ${id}::uuid AND deleted_at IS NULL FOR UPDATE`;
        if (locked.length === 0) return null;
        const old = await tx.policy.findUniqueOrThrow({ where: { id } });
        if ((await tx.policy.count({ where: { renewalOfId: id, deletedAt: null } })) > 0) {
          throw new AlreadyRenewed();
        }
        const computed = renewalDates({ endDate: dayOf(old.endDate), dueDate: dayOf(old.dueDate) });
        const endDate = given.endDate ?? computed?.endDate;
        const dueDate = given.dueDate ?? given.endDate ?? computed?.dueDate;
        const startDate = given.startDate ?? computed?.startDate;
        if (!dueDate) return "no_dates" as const;

        const next = await tx.policy.create({
          data: {
            clientId: old.clientId,
            vehicleId: old.vehicleId,
            renewalOfId: old.id,
            policyType: "Rollover",
            renewalStatus: "follow_up",
            lob: old.lob,
            insurer: old.insurer,
            product: old.product,
            subProduct: old.subProduct,
            paymentMode: old.paymentMode,
            premiumPaymentMode: old.premiumPaymentMode,
            premiumPaymentTerm: old.premiumPaymentTerm,
            policyTerm: old.policyTerm,
            associateCode: old.associateCode,
            associateName: old.associateName,
            rmSaName: old.rmSaName,
            bmName: old.bmName,
            refName: old.refName,
            refMobile: old.refMobile,
            intermediaryName: old.intermediaryName,
            startDate: startDate ? asDate(startDate) : null,
            endDate: endDate ? asDate(endDate) : null,
            dueDate: asDate(dueDate),
          },
          include: POLICY_INCLUDE,
        });
        await tx.policy.update({ where: { id }, data: { renewalStatus: "renewed" } });
        return next;
      });

      if (created === null) return notFound(reply);
      if (created === "no_dates") {
        return fail(
          reply,
          400,
          "no_dates",
          "This policy has no end or due date to renew from. Enter the new dates.",
        );
      }
      return reply.code(201).send(toPolicyDto(created));
    } catch (err) {
      if (err instanceof AlreadyRenewed) {
        return fail(reply, 409, "already_renewed", "This policy has already been renewed");
      }
      throw err;
    }
  });
}
