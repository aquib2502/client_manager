import type { Prisma, PrismaClient } from "@prisma/client";
import type { FastifyInstance, FastifyReply } from "fastify";
import {
  DEAL_STATUSES,
  dealBaseSchema,
  dealInputSchema,
  normalizeRegNo,
  type DealInput,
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
import { applyVehicleEdit, resolveVehicle } from "../vehicles/resolve";
import { DEAL_DETAIL_INCLUDE, DEAL_INCLUDE, toDealDto, toExpenseDto } from "./dto";

type Db = PrismaClient;

/** Vehicle fields an edit may empty. The registration number identifies the car, so it only changes. */
const CLEARABLE = ["makeModel", "regYear", "fuel", "engineNo", "chassisNo", "kind"] as const;

/** Splits the sent vehicle into what to save and which fields were sent blank (to be emptied). */
function splitBlanks(vehicle: unknown) {
  if (!vehicle || typeof vehicle !== "object") return { typed: vehicle, blank: [] as string[] };
  const entries = Object.entries(vehicle);
  const isBlank = (v: unknown) => v === null || (typeof v === "string" && v.trim() === "");
  return {
    typed: Object.fromEntries(entries.filter(([, v]) => !isBlank(v))),
    blank: entries.filter(([, v]) => isBlank(v)).map(([k]) => k),
  };
}

const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const text = (v: unknown): string | undefined => {
  const first = firstValue(v);
  return typeof first === "string" && first.trim() ? first.trim() : undefined;
};
const isStatus = (s: string | undefined): s is (typeof DEAL_STATUSES)[number] =>
  s !== undefined && (DEAL_STATUSES as readonly string[]).includes(s);

const fieldError = (reply: FastifyReply, fields: Record<string, string>) =>
  fail(reply, 400, "validation_error", "Please check the highlighted fields", { fields });

async function checkClients(db: Db, ids: Record<string, string | undefined>) {
  const errors: Record<string, string> = {};
  for (const [field, id] of Object.entries(ids)) {
    if (id && (await db.client.count({ where: { id, deletedAt: null } })) === 0) {
      errors[field] = "Client not found";
    }
  }
  return errors;
}

/** Column values for the fields sent. A key that was sent empty is cleared; `sent` is the raw body (edits only). */
function columns(input: Partial<DealInput>, sent?: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  const take = (key: keyof DealInput, map: (v: never) => unknown = (v) => v) => {
    if (sent ? key in sent : input[key] !== undefined) {
      const v = input[key];
      data[key] = v === undefined ? null : map(v as never);
    }
  };
  take("buyDate", toDate);
  take("sellDate", toDate);
  take("buyPrice");
  take("sellPrice");
  take("notes");
  for (const side of ["seller", "buyer"] as const) {
    const idKey = `${side}ClientId` as keyof DealInput;
    const nameKey = `${side}Name` as keyof DealInput;
    const mobileKey = `${side}Mobile` as keyof DealInput;
    take(idKey);
    take(nameKey);
    take(mobileKey);
    // A linked client wins: typed details are cleared. Typed details without a link unlink the client.
    if (input[idKey]) {
      data[nameKey] = null;
      data[mobileKey] = null;
    } else if (!sent && (input[nameKey] || input[mobileKey])) {
      data[idKey] = null;
    } else if (sent && !(idKey in sent) && (input[nameKey] || input[mobileKey])) {
      data[idKey] = null;
    }
  }
  return data;
}

export function registerDealRoutes(app: FastifyInstance, db: Db): void {
  app.get("/api/deals/summary", async () => {
    const rows = await db.vehicleDeal.findMany({
      where: { deletedAt: null },
      include: DEAL_INCLUDE,
    });
    const deals = rows.map(toDealDto);
    const stock = deals.filter((d) => d.status === "in_stock");
    const sold = deals.filter((d) => d.status === "sold");
    const round = (paise: number) => Math.round(paise) / 100;
    return {
      inStock: {
        count: stock.length,
        invested: round(stock.reduce((s, d) => s + Math.round(d.costSoFar * 100), 0)),
      },
      sold: {
        count: sold.length,
        profit: round(sold.reduce((s, d) => s + Math.round((d.profit ?? 0) * 100), 0)),
        withoutPrices: sold.filter((d) => d.profit === null).length,
      },
    };
  });

  app.get("/api/deals", async (req) => {
    const query = req.query as Record<string, unknown>;
    const { page, pageSize, q } = pagingSchema.parse(query);
    const and: Prisma.VehicleDealWhereInput[] = [{ deletedAt: null }];
    const status = text(query.status);
    if (isStatus(status)) and.push({ status });

    const term = (q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    if (term) {
      const like = escapeLike(term);
      const reg = normalizeRegNo(term);
      const contains = { contains: like, mode: "insensitive" as const };
      and.push({
        OR: [
          ...(reg ? [{ vehicle: { regNo: { contains: escapeLike(reg) } } }] : []),
          { vehicle: { regNote: contains } },
          { vehicle: { makeModel: contains } },
          { sellerName: contains },
          { buyerName: contains },
          { seller: { name: contains } },
          { buyer: { name: contains } },
        ],
      });
    }

    const where: Prisma.VehicleDealWhereInput = { AND: and };
    const [rows, total] = await Promise.all([
      db.vehicleDeal.findMany({
        where,
        include: DEAL_INCLUDE,
        orderBy: [
          { status: "asc" },
          { buyDate: { sort: "desc", nulls: "last" } },
          { createdAt: "desc" },
          { id: "asc" },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.vehicleDeal.count({ where }),
    ]);
    return { items: rows.map(toDealDto), total, page, pageSize };
  });

  const detail = async (id: string) => {
    const row = await db.vehicleDeal.findFirst({
      where: { id, deletedAt: null },
      include: DEAL_DETAIL_INCLUDE,
    });
    return row ? { ...toDealDto(row), expenses: row.expenses.map(toExpenseDto) } : null;
  };

  app.get("/api/deals/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const deal = isUuid(id) ? await detail(id) : null;
    return deal ?? notFound(reply);
  });

  app.post("/api/deals", async (req, reply) => {
    const parsed = dealInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    const errors = await checkClients(db, {
      sellerClientId: input.sellerClientId,
      buyerClientId: input.buyerClientId,
    });
    if (Object.keys(errors).length > 0) return fieldError(reply, errors);

    const vehicleId = (await resolveVehicle(db, input.vehicle!))!;
    const created = await db.vehicleDeal.create({
      data: {
        vehicleId,
        status: input.status ?? "in_stock",
        ...columns(input),
      } as Prisma.VehicleDealUncheckedCreateInput,
      select: { id: true },
    });
    return reply.code(201).send(await detail(created.id));
  });

  app.patch("/api/deals/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const { typed, blank } = splitBlanks(raw.vehicle);
    const parsed = dealBaseSchema.partial().safeParse({ ...raw, vehicle: typed });
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    const existing = await db.vehicleDeal.findFirst({
      where: { id, deletedAt: null },
      select: { vehicleId: true, vehicle: { select: { regNo: true, makeModel: true, regNote: true } } },
    });
    if (!existing) return notFound(reply);
    const cleared = CLEARABLE.filter((k) => blank.includes(k));
    const had = existing.vehicle;
    if (blank.includes("regNo") && had.regNo) {
      return fieldError(reply, { regNo: "Change the number instead of removing it" });
    }
    if (cleared.includes("makeModel") && !had.regNo && !had.regNote && !input.vehicle?.regNo) {
      return fieldError(reply, { vehicle: "Enter the registration number or make/model" });
    }
    if ("status" in raw && input.status === undefined) {
      return fieldError(reply, { status: "Choose in stock or sold" });
    }
    const errors = await checkClients(db, {
      sellerClientId: input.sellerClientId,
      buyerClientId: input.buyerClientId,
    });
    if (Object.keys(errors).length > 0) return fieldError(reply, errors);

    const data: Record<string, unknown> = columns(input, raw);
    if (input.status) data.status = input.status;
    if (input.vehicle) {
      data.vehicleId =
        (await applyVehicleEdit(db, existing.vehicleId, input.vehicle)) ?? existing.vehicleId;
    }
    if (cleared.length > 0) {
      await db.vehicle.update({
        where: { id: (data.vehicleId as string | undefined) ?? existing.vehicleId },
        data: Object.fromEntries(cleared.map((k) => [k, null])),
      });
    }
    await db.vehicleDeal.update({
      where: { id },
      data: data as Prisma.VehicleDealUncheckedUpdateInput,
    });
    return detail(id);
  });

  app.delete("/api/deals/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const { count } = await db.vehicleDeal.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return count === 0 ? notFound(reply) : reply.code(204).send();
  });

  app.post("/api/deals/:id/restore", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const { count } = await db.vehicleDeal.updateMany({
      where: { id, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    if (count === 0) return notFound(reply);
    return detail(id);
  });
}
