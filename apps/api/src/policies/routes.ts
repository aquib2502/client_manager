import { Prisma, type PrismaClient } from "@prisma/client";
import type { FastifyInstance, FastifyReply } from "fastify";
import {
  RENEWAL_STATUSES,
  addDays,
  isValidDay,
  normalizeRegNo,
  policyInputSchema,
  todayIso,
  type PolicyInput,
} from "@cm/shared";
import {
  MAX_QUERY_LENGTH,
  escapeLike,
  fail,
  firstValue,
  isUuid,
  notFound,
  pagingSchema,
  validationError,
} from "../http";
import { windowDays } from "../settings/window";
import { POLICY_INCLUDE, toPolicyDto } from "./dto";

type Db = PrismaClient;
type Now = () => Date;

const DAY_KEYS = ["loginDate", "issuanceDate", "startDate", "endDate", "dueDate"] as const;
const PLAIN_KEYS = [
  "policyType",
  "lob",
  "insurer",
  "product",
  "subProduct",
  "policyNo",
  "proposalNo",
  "netPremium",
  "gstAmt",
  "grossPremium",
  "sumAssured",
  "odPremium",
  "tpPremium",
  "ncbPercent",
  "commissionBasedOn",
  "creditedPremium",
  "paymentMode",
  "premiumPaymentMode",
  "premiumPaymentTerm",
  "policyTerm",
  "associateCode",
  "associateName",
  "rmSaName",
  "bmName",
  "policyCopyStatus",
  "issueStatus",
  "renewalStatus",
  "notes",
] as const;

const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

/** Columns to write. On create, missing fields are skipped; on edit, a key that was sent but is empty is cleared. */
function columns(parsed: Partial<PolicyInput>, sent?: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const key of PLAIN_KEYS) {
    if (sent ? key in sent : parsed[key] !== undefined) data[key] = parsed[key] ?? null;
  }
  for (const key of DAY_KEYS) {
    if (sent ? key in sent : parsed[key] !== undefined) {
      const v = parsed[key];
      data[key] = v ? toDate(v) : null;
    }
  }
  return data;
}

export const duplicatePolicyNo = (reply: FastifyReply, existingId?: string) =>
  fail(reply, 409, "duplicate_policy_no", "A policy with this number already exists", {
    existingId,
  });

async function liveClientExists(db: Db, id: string): Promise<boolean> {
  return (await db.client.count({ where: { id, deletedAt: null } })) > 0;
}

const VEHICLE_FIELDS = [
  "makeModel",
  "regYear",
  "fuel",
  "ccGvw",
  "seating",
  "engineNo",
  "chassisNo",
  "kind",
] as const;

/** Apply the vehicle details that were typed (other than the reg no) to an existing vehicle. */
async function updateVehicleFields(
  db: Db,
  id: string,
  v: NonNullable<PolicyInput["vehicle"]>,
): Promise<void> {
  const data: Record<string, unknown> = {};
  for (const key of VEHICLE_FIELDS) if (v[key] !== undefined) data[key] = v[key];
  if (Object.keys(data).length > 0) await db.vehicle.update({ where: { id }, data });
}

/** Find the vehicle with this registration number (updating typed details), or create one. Null when nothing was given. */
async function resolveVehicle(
  db: Db,
  v: NonNullable<PolicyInput["vehicle"]>,
): Promise<string | null> {
  if (v.regNo) {
    const found = await db.vehicle.findUnique({ where: { regNo: v.regNo }, select: { id: true } });
    if (found) {
      await updateVehicleFields(db, found.id, v);
      return found.id;
    }
  } else if (!Object.values(v).some((x) => x !== undefined)) {
    return null;
  }
  return (await db.vehicle.create({ data: v, select: { id: true } })).id;
}

const text = (v: unknown): string | undefined => {
  const first = firstValue(v);
  return typeof first === "string" && first.trim() ? first.trim() : undefined;
};

const isRenewalStatus = (s: string | undefined): s is (typeof RENEWAL_STATUSES)[number] =>
  s !== undefined && (RENEWAL_STATUSES as readonly string[]).includes(s);

export function registerPolicyRoutes(
  app: FastifyInstance,
  db: Db,
  now: Now,
  timeZone: string,
): void {
  app.get("/api/policies", async (req) => {
    const query = req.query as Record<string, unknown>;
    const { page, pageSize, q } = pagingSchema.parse(query);
    const today = todayIso(now(), timeZone);
    const and: Prisma.PolicyWhereInput[] = [{ deletedAt: null }];

    const status = text(query.status);
    if (isRenewalStatus(status)) and.push({ renewalStatus: status });

    const due = text(query.due);
    const open = { renewalStatus: { notIn: ["renewed", "lost"] } } as Prisma.PolicyWhereInput;
    if (due === "overdue") and.push(open, { dueDate: { lt: toDate(today) } });
    if (due === "soon") {
      const last = addDays(today, await windowDays(db));
      and.push(open, { dueDate: { gte: toDate(today), lte: toDate(last) } });
    }

    const from = text(query.dueFrom);
    const to = text(query.dueTo);
    if (from && isValidDay(from)) and.push({ dueDate: { gte: toDate(from) } });
    if (to && isValidDay(to)) and.push({ dueDate: { lte: toDate(to) } });

    const insurer = text(query.insurer);
    if (insurer)
      and.push({ insurer: { contains: escapeLike(insurer.slice(0, 100)), mode: "insensitive" } });
    const clientId = text(query.clientId);
    if (clientId && isUuid(clientId)) and.push({ clientId });

    const term = (q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    if (term) {
      const like = escapeLike(term);
      const reg = normalizeRegNo(term);
      and.push({
        OR: [
          { policyNo: { contains: like, mode: "insensitive" } },
          { client: { name: { contains: like, mode: "insensitive" } } },
          { vehicle: { makeModel: { contains: like, mode: "insensitive" } } },
          ...(reg ? [{ vehicle: { regNo: { contains: escapeLike(reg) } } }] : []),
        ],
      });
    }

    const where: Prisma.PolicyWhereInput = { AND: and };
    const [rows, total] = await Promise.all([
      db.policy.findMany({
        where,
        include: POLICY_INCLUDE,
        orderBy: [
          { dueDate: { sort: "asc", nulls: "last" } },
          { client: { name: "asc" } },
          { id: "asc" },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.policy.count({ where }),
    ]);
    return { items: rows.map(toPolicyDto), total, page, pageSize };
  });

  app.get("/api/policies/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = isUuid(id)
      ? await db.policy.findFirst({ where: { id, deletedAt: null }, include: POLICY_INCLUDE })
      : null;
    return row ? toPolicyDto(row) : notFound(reply);
  });

  app.post("/api/policies", async (req, reply) => {
    const parsed = policyInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    if (!(await liveClientExists(db, input.clientId))) {
      return fail(reply, 400, "validation_error", "Please check the highlighted fields", {
        fields: { clientId: "Client not found" },
      });
    }
    if (input.policyNo) {
      const clash = await db.policy.findUnique({
        where: { policyNo: input.policyNo },
        select: { id: true },
      });
      if (clash) return duplicatePolicyNo(reply, clash.id);
    }
    const vehicleId = input.vehicle ? await resolveVehicle(db, input.vehicle) : null;
    try {
      const row = await db.policy.create({
        data: {
          clientId: input.clientId,
          vehicleId,
          ...columns(input),
        } as Prisma.PolicyUncheckedCreateInput,
        include: POLICY_INCLUDE,
      });
      return reply.code(201).send(toPolicyDto(row));
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return duplicatePolicyNo(reply);
      }
      throw err;
    }
  });

  app.patch("/api/policies/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const parsed = policyInputSchema.partial().safeParse(raw);
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    const existing = await db.policy.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, vehicleId: true },
    });
    if (!existing) return notFound(reply);
    if ("renewalStatus" in raw && input.renewalStatus === undefined) {
      return fail(reply, 400, "validation_error", "Please check the highlighted fields", {
        fields: { renewalStatus: "Choose a status" },
      });
    }

    const data: Record<string, unknown> = columns(input, raw);
    if (input.clientId) {
      if (!(await liveClientExists(db, input.clientId))) {
        return fail(reply, 400, "validation_error", "Please check the highlighted fields", {
          fields: { clientId: "Client not found" },
        });
      }
      data.clientId = input.clientId;
    }
    if ("vehicle" in raw) {
      if (!input.vehicle) {
        data.vehicleId = null; // vehicle: null removes it from this policy
      } else if (!input.vehicle.regNo && existing.vehicleId) {
        // Details typed without a reg no belong to the vehicle the policy already has (no orphans).
        await updateVehicleFields(db, existing.vehicleId, input.vehicle);
        data.vehicleId = existing.vehicleId;
      } else {
        const typed = input.vehicle;
        let attached = false;
        if (typed.regNo && existing.vehicleId) {
          const taken = await db.vehicle.findUnique({
            where: { regNo: typed.regNo },
            select: { id: true },
          });
          const current = await db.vehicle.findUnique({
            where: { id: existing.vehicleId },
            select: { regNo: true },
          });
          if (!taken && current && !current.regNo) {
            // The registration came through for a car that had none (or only a "NEW ..." placeholder).
            await db.vehicle.update({
              where: { id: existing.vehicleId },
              data: { regNo: typed.regNo, regNote: null },
            });
            await updateVehicleFields(db, existing.vehicleId, typed);
            data.vehicleId = existing.vehicleId;
            attached = true;
          }
        }
        if (!attached) data.vehicleId = await resolveVehicle(db, typed);
      }
    }
    if (input.policyNo) {
      const clash = await db.policy.findUnique({
        where: { policyNo: input.policyNo },
        select: { id: true },
      });
      if (clash && clash.id !== id) return duplicatePolicyNo(reply, clash.id);
    }
    try {
      const row = await db.policy.update({
        where: { id },
        data: data as Prisma.PolicyUncheckedUpdateInput,
        include: POLICY_INCLUDE,
      });
      return toPolicyDto(row);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return duplicatePolicyNo(reply);
      }
      throw err;
    }
  });

  app.delete("/api/policies/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const found = await db.$transaction(async (tx) => {
      const policy = await tx.policy.findFirst({
        where: { id, deletedAt: null },
        select: { renewalOfId: true },
      });
      if (!policy) return false;
      await tx.policy.update({ where: { id }, data: { deletedAt: new Date() } });
      if (policy.renewalOfId) {
        // Deleting the only live renewal re-opens the policy it renewed.
        const others = await tx.policy.count({
          where: { renewalOfId: policy.renewalOfId, deletedAt: null, id: { not: id } },
        });
        if (others === 0) {
          await tx.policy.updateMany({
            where: { id: policy.renewalOfId, renewalStatus: "renewed" },
            data: { renewalStatus: "follow_up" },
          });
        }
      }
      return true;
    });
    return found ? reply.code(204).send() : notFound(reply);
  });

  app.post("/api/policies/:id/restore", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const result = await db.$transaction(async (tx) => {
      const policy = await tx.policy.findFirst({
        where: { id, deletedAt: { not: null } },
        select: { renewalOfId: true },
      });
      if (!policy) return "missing" as const;
      if (policy.renewalOfId) {
        const sibling = await tx.policy.count({
          where: { renewalOfId: policy.renewalOfId, deletedAt: null, id: { not: id } },
        });
        if (sibling > 0) return "already_renewed" as const;
        await tx.policy.updateMany({
          where: { id: policy.renewalOfId, deletedAt: null },
          data: { renewalStatus: "renewed" },
        });
      }
      await tx.policy.update({ where: { id }, data: { deletedAt: null } });
      return "ok" as const;
    });
    if (result === "missing") return notFound(reply);
    if (result === "already_renewed") {
      return fail(
        reply,
        409,
        "already_renewed",
        "Another renewal of the original policy already exists",
      );
    }
    const row = await db.policy.findUniqueOrThrow({ where: { id }, include: POLICY_INCLUDE });
    return toPolicyDto(row);
  });
}
