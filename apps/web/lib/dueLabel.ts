import { daysBetween } from "@cm/shared";

export type DueTone = "overdue" | "soon" | "later" | "none";

export function dueLabel(dueDate: string | null, today: string): { text: string; tone: DueTone } {
  if (!dueDate) return { text: "No due date", tone: "none" };
  const days = daysBetween(today, dueDate);
  if (days < 0)
    return { text: `Overdue by ${-days} ${-days === 1 ? "day" : "days"}`, tone: "overdue" };
  if (days === 0) return { text: "Due today", tone: "soon" };
  if (days === 1) return { text: "Due tomorrow", tone: "soon" };
  return { text: `Due in ${days} days`, tone: "later" };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-10-26" -> "26 Oct 2026" */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? "?"} ${y}`;
}
