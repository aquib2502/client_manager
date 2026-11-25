import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { addDays, todayIso } from "@cm/shared";
import { POLICY_INCLUDE, dayOf, toPolicyDto } from "../policies/dto";
import { toFollowUpDto } from "../policies/followups";
import { windowDays } from "../settings/window";

const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const MAX_ROWS = 500;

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

    // Open policies of live clients that could appear in any section.
    const rows = await db.policy.findMany({
      where: {
        deletedAt: null,
        renewalStatus: { notIn: ["renewed", "lost"] },
        client: { deletedAt: null },
        OR: [
          { dueDate: { lte: toDate(last) } },
          { followUps: { some: { nextReminderDate: { lte: toDate(today) } } } },
        ],
      },
      include: {
        ...POLICY_INCLUDE,
        followUps: { orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 1 },
      },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { id: "asc" }],
      take: MAX_ROWS,
    });

    type Item = ReturnType<typeof toPolicyDto> & {
      lastFollowUp: ReturnType<typeof toFollowUpDto> | null;
    };
    const reminders: Item[] = [];
    const overdue: Item[] = [];
    const dueSoon: Item[] = [];

    for (const row of rows) {
      const latest = row.followUps[0] ?? null;
      const item: Item = {
        ...toPolicyDto(row),
        lastFollowUp: latest ? toFollowUpDto(latest) : null,
      };
      const reminderDay = dayOf(latest?.nextReminderDate ?? null);
      const due = item.dueDate;
      // Each policy goes in exactly one section: reminders, then overdue, then due soon.
      if (reminderDay && reminderDay <= today) reminders.push(item);
      else if (due && due < today) overdue.push(item);
      else if (due && due <= last) dueSoon.push(item);
    }

    const reminderOf = (i: Item) => i.lastFollowUp?.nextReminderDate ?? "";
    reminders.sort(
      (a, b) =>
        reminderOf(a).localeCompare(reminderOf(b)) || a.client.name.localeCompare(b.client.name),
    );
    // overdue and dueSoon already arrive sorted by due date from the query.

    return {
      today,
      windowDays: windowSize,
      counts: { reminders: reminders.length, overdue: overdue.length, dueSoon: dueSoon.length },
      reminders,
      overdue,
      dueSoon,
    };
  });
}
