import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { expenseInputSchema, todayIso } from "@cm/shared";
import { isUuid, notFound, validationError } from "../http";
import { dayOf } from "../policies/dto";
import { toExpenseDto } from "./dto";

const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const objectOf = (body: unknown): Record<string, unknown> =>
  body && typeof body === "object" && !Array.isArray(body)
    ? { ...(body as Record<string, unknown>) }
    : {};

export function registerExpenseRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  now: () => Date,
  timeZone: string,
): void {
  const dealAlive = async (id: string) =>
    isUuid(id) && (await db.vehicleDeal.count({ where: { id, deletedAt: null } })) > 0;

  app.post("/api/deals/:id/expenses", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!(await dealAlive(id))) return notFound(reply);
    const body = objectOf(req.body);
    if (body.date === undefined || body.date === "" || body.date === null)
      body.date = todayIso(now(), timeZone);
    const parsed = expenseInputSchema.safeParse(body);
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    const created = await db.dealExpense.create({
      data: {
        dealId: id,
        amount: input.amount,
        date: input.date ? toDate(input.date) : null,
        category: input.category ?? null,
        note: input.note ?? null,
      },
    });
    return reply.code(201).send(toExpenseDto(created));
  });

  app.patch("/api/deals/:id/expenses/:eid", async (req, reply) => {
    const { id, eid } = req.params as { id: string; eid: string };
    if (!(await dealAlive(id)) || !isUuid(eid)) return notFound(reply);
    const existing = await db.dealExpense.findFirst({ where: { id: eid, dealId: id } });
    if (!existing) return notFound(reply);
    // Merge the edit over the current values and validate the whole expense.
    const merged = {
      amount: existing.amount.toNumber(),
      date: dayOf(existing.date),
      category: existing.category,
      note: existing.note,
      ...objectOf(req.body),
    };
    const parsed = expenseInputSchema.safeParse(merged);
    if (!parsed.success) return validationError(reply, parsed.error);
    const input = parsed.data;
    const updated = await db.dealExpense.update({
      where: { id: eid },
      data: {
        amount: input.amount,
        date: input.date ? toDate(input.date) : null,
        category: input.category ?? null,
        note: input.note ?? null,
      },
    });
    return toExpenseDto(updated);
  });

  app.delete("/api/deals/:id/expenses/:eid", async (req, reply) => {
    const { id, eid } = req.params as { id: string; eid: string };
    if (!(await dealAlive(id)) || !isUuid(eid)) return notFound(reply);
    const { count } = await db.dealExpense.deleteMany({ where: { id: eid, dealId: id } });
    return count === 0 ? notFound(reply) : reply.code(204).send();
  });
}
