import type { Prisma, PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { addDays, todayIso } from "@cm/shared";
import { POLICY_INCLUDE, dayOf, toPolicyDto } from "../policies/dto";
import { toFollowUpDto } from "../policies/followups";
import { windowDays } from "../settings/window";

const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

/** Rows shown per section for overdue / due soon; the counts still report the true totals. */
export const SECTION_LIMIT = 200;
/** Safety net for reminders (a promised call must never be hidden, so this is generous). */
const REMINDER_LIMIT = 1000;

const LATEST_FOLLOW_UP = {
  followUps: { orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 1 },
} satisfies Prisma.PolicyInclude;

export function registerTodayRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  now: () => Date,
  timeZone: string,
): void {
  app.get("/api/today", async () => {
    const today = todayIso(now(), timeZone);
    const windowSize = await windowDays(db);
    const last = addDays(today, windowSize);

    const open: Prisma.PolicyWhereInput = {
      deletedAt: null,
      renewalStatus: { notIn: ["renewed", "lost"] },
      client: { deletedAt: null },
    };

    // 1. Reminders get their own query, independent of due dates and of how many overdue policies
    //    exist, so a promised call can never be pushed out by a long list.
    const candidates = await db.policy.findMany({
      where: { ...open, followUps: { some: { nextReminderDate: { lte: toDate(today) } } } },
      include: { ...POLICY_INCLUDE, ...LATEST_FOLLOW_UP },
      take: REMINDER_LIMIT,
    });
    // Only the latest follow-up counts: an older reminder is cancelled by a newer follow-up.
    const reminderRows = candidates.filter((row) => {
      const next = dayOf(row.followUps[0]?.nextReminderDate ?? null);
      return next !== null && next <= today;
    });
    const reminders = reminderRows
      .map((row) => ({
        ...toPolicyDto(row),
        lastFollowUp: toFollowUpDto(row.followUps[0]!),
      }))
      .sort(
        (a, b) =>
          (a.lastFollowUp.nextReminderDate ?? "").localeCompare(
            b.lastFollowUp.nextReminderDate ?? "",
          ) || a.client.name.localeCompare(b.client.name),
      );
    const reminderIds = reminderRows.map((r) => r.id);

    // 2. Overdue and due soon exclude whatever is already a reminder, so nobody appears twice.
    const section = async (dueDate: Prisma.DateTimeNullableFilter) => {
      const where: Prisma.PolicyWhereInput = { ...open, dueDate, id: { notIn: reminderIds } };
      const [rows, total] = await Promise.all([
        db.policy.findMany({
          where,
          include: { ...POLICY_INCLUDE, ...LATEST_FOLLOW_UP },
          orderBy: [{ dueDate: "asc" }, { id: "asc" }],
          take: SECTION_LIMIT,
        }),
        db.policy.count({ where }),
      ]);
      const items = rows.map((row) => ({
        ...toPolicyDto(row),
        lastFollowUp: row.followUps[0] ? toFollowUpDto(row.followUps[0]) : null,
      }));
      return { items, total };
    };

    const overdue = await section({ lt: toDate(today) });
    const dueSoon = await section({ gte: toDate(today), lte: toDate(last) });

    return {
      today,
      windowDays: windowSize,
      counts: {
        reminders: reminders.length,
        overdue: overdue.total,
        dueSoon: dueSoon.total,
      },
      truncated: {
        overdue: overdue.total > overdue.items.length,
        dueSoon: dueSoon.total > dueSoon.items.length,
      },
      reminders,
      overdue: overdue.items,
      dueSoon: dueSoon.items,
    };
  });
}
