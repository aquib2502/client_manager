import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { followUpInputSchema, outcomeToStatus, todayIso } from "@cm/shared";
import { isUuid, notFound, validationError } from "../http";
import { dayOf } from "./dto";

type Row = {
  id: string;
  policyId: string;
  date: Date;
  note: string | null;
  outcome: string | null;
  nextReminderDate: Date | null;
  createdAt: Date;
};

export const toFollowUpDto = (f: Row) => ({
  id: f.id,
  policyId: f.policyId,
  date: dayOf(f.date) as string,
  note: f.note,
  outcome: f.outcome,
  nextReminderDate: dayOf(f.nextReminderDate),
  createdAt: f.createdAt,
});

const asDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const objectOf = (body: unknown): Record<string, unknown> =>
  body && typeof body === "object" && !Array.isArray(body)
    ? { ...(body as Record<string, unknown>) }
    : {};

export function registerFollowUpRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  now: () => Date,
  timeZone: string,
): void {
  const policyAlive = async (id: string) =>
    isUuid(id) && (await db.policy.count({ where: { id, deletedAt: null } })) > 0;

  app.get("/api/policies/:id/follow-ups", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!(await policyAlive(id))) return notFound(reply);
    const rows = await db.followUp.findMany({
      where: { policyId: id },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    return { items: rows.map(toFollowUpDto) };
  });

  app.post("/api/policies/:id/follow-ups", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!(await policyAlive(id))) return notFound(reply);
    const body = objectOf(req.body);
    if (body.date === undefined || body.date === "" || body.date === null)
      body.date = todayIso(now(), timeZone);
    const parsed = followUpInputSchema.safeParse(body);
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    const row = await db.$transaction(async (tx) => {
      const created = await tx.followUp.create({
        data: {
          policyId: id,
          date: asDate(input.date),
          note: input.note ?? null,
          outcome: input.outcome ?? null,
          nextReminderDate: input.nextReminderDate ? asDate(input.nextReminderDate) : null,
        },
      });
      // A policy that already has a live renewal stays "renewed": a late note must not re-open it.
      const renewals = await tx.policy.count({ where: { renewalOfId: id, deletedAt: null } });
      if (renewals === 0) {
        await tx.policy.update({
          where: { id },
          data: { renewalStatus: outcomeToStatus(input.outcome) },
        });
      }
      return created;
    });
    return reply.code(201).send(toFollowUpDto(row));
  });

  app.patch("/api/policies/:id/follow-ups/:fid", async (req, reply) => {
    const { id, fid } = req.params as { id: string; fid: string };
    if (!(await policyAlive(id)) || !isUuid(fid)) return notFound(reply);
    const existing = await db.followUp.findFirst({ where: { id: fid, policyId: id } });
    if (!existing) return notFound(reply);
    // Merge the edit over the current values, then validate the whole thing (keeps the reminder rule honest).
    const merged = {
      date: dayOf(existing.date),
      note: existing.note,
      outcome: existing.outcome,
      nextReminderDate: dayOf(existing.nextReminderDate),
      ...objectOf(req.body),
    };
    const parsed = followUpInputSchema.safeParse(merged);
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    const row = await db.followUp.update({
      where: { id: fid },
      data: {
        date: asDate(input.date),
        note: input.note ?? null,
        outcome: input.outcome ?? null,
        nextReminderDate: input.nextReminderDate ? asDate(input.nextReminderDate) : null,
      },
    });
    return toFollowUpDto(row);
  });

  app.delete("/api/policies/:id/follow-ups/:fid", async (req, reply) => {
    const { id, fid } = req.params as { id: string; fid: string };
    if (!(await policyAlive(id)) || !isUuid(fid)) return notFound(reply);
    const { count } = await db.followUp.deleteMany({ where: { id: fid, policyId: id } });
    return count === 0 ? notFound(reply) : reply.code(204).send();
  });
}
