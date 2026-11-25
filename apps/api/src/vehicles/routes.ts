import type { FastifyInstance } from "fastify";
import type { Prisma, PrismaClient } from "@prisma/client";
import { normalizeRegNo, vehicleInputSchema } from "@cm/shared";
import {
  MAX_QUERY_LENGTH,
  escapeLike,
  fail,
  isUuid,
  notFound,
  pagingSchema,
  validationError,
} from "../http";

type Db = Pick<PrismaClient, "vehicle">;

const SELECT = {
  id: true,
  regNo: true,
  makeModel: true,
  regYear: true,
  fuel: true,
  ccGvw: true,
  seating: true,
  engineNo: true,
  chassisNo: true,
  kind: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VehicleSelect;

const FIELDS = [
  "regNo",
  "makeModel",
  "regYear",
  "fuel",
  "ccGvw",
  "seating",
  "engineNo",
  "chassisNo",
  "kind",
] as const;

const duplicate = (reply: Parameters<typeof fail>[0], existingId: string) =>
  fail(reply, 409, "duplicate_reg_no", "A vehicle with this registration number already exists", {
    existingId,
  });

export function registerVehicleRoutes(app: FastifyInstance, db: Db): void {
  app.get("/api/vehicles", async (req) => {
    const { page, pageSize, q } = pagingSchema.parse(req.query);
    const term = (q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    const where: Prisma.VehicleWhereInput = {};
    if (term) {
      const reg = normalizeRegNo(term);
      where.OR = [
        ...(reg ? [{ regNo: { contains: escapeLike(reg) } }] : []),
        { makeModel: { contains: escapeLike(term), mode: "insensitive" as const } },
      ];
    }
    const [items, total] = await Promise.all([
      db.vehicle.findMany({
        where,
        select: SELECT,
        orderBy: [{ createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.vehicle.count({ where }),
    ]);
    return { items, total, page, pageSize };
  });

  app.get("/api/vehicles/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const vehicle = isUuid(id)
      ? await db.vehicle.findUnique({ where: { id }, select: SELECT })
      : null;
    return vehicle ?? notFound(reply);
  });

  app.post("/api/vehicles", async (req, reply) => {
    const parsed = vehicleInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(reply, parsed.error);
    if (parsed.data.regNo) {
      const clash = await db.vehicle.findUnique({
        where: { regNo: parsed.data.regNo },
        select: { id: true },
      });
      if (clash) return duplicate(reply, clash.id);
    }
    const vehicle = await db.vehicle.create({ data: parsed.data, select: SELECT });
    return reply.code(201).send(vehicle);
  });

  app.patch("/api/vehicles/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const parsed = vehicleInputSchema.safeParse(raw);
    if (!parsed.success) return validationError(reply, parsed.error);
    const existing = await db.vehicle.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return notFound(reply);

    const data: Record<string, string | number | null> = {};
    for (const key of FIELDS) {
      if (key in raw) data[key] = parsed.data[key] ?? null; // an emptied field is cleared
    }
    if (typeof data.regNo === "string") {
      const clash = await db.vehicle.findUnique({
        where: { regNo: data.regNo },
        select: { id: true },
      });
      if (clash && clash.id !== id) return duplicate(reply, clash.id);
    }
    return db.vehicle.update({ where: { id }, data, select: SELECT });
  });

  app.delete("/api/vehicles/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const vehicle = await db.vehicle.findUnique({
      where: { id },
      select: { _count: { select: { policies: true, deals: true } } },
    });
    if (!vehicle) return notFound(reply);
    if (vehicle._count.policies > 0 || vehicle._count.deals > 0) {
      return fail(
        reply,
        409,
        "in_use",
        "This vehicle is used by a policy or deal and cannot be deleted",
      );
    }
    await db.vehicle.delete({ where: { id } });
    return reply.code(204).send();
  });
}
