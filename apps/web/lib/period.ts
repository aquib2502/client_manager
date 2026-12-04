import { addDays } from "@cm/shared";
import { formatDay } from "./dueLabel";

/** Dashboard period presets. Weeks start on Monday. All dates are YYYY-MM-DD. */
export type PresetKey = "today" | "yesterday" | "thisWeek" | "lastWeek" | "thisMonth" | "lastMonth";

export interface Period {
  key: PresetKey | "custom";
  from: string;
  to: string;
}

export const PRESETS: { key: PresetKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "thisWeek", label: "This week" },
  { key: "lastWeek", label: "Last week" },
  { key: "thisMonth", label: "This month" },
  { key: "lastMonth", label: "Last month" },
];

/** Monday of the week containing `day`. */
export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/** The date range of a preset, relative to `today`. */
export function presetRange(key: PresetKey, today: string): Period {
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  switch (key) {
    case "today":
      return { key, from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { key, from: y, to: y };
    }
    case "thisWeek":
      return { key, from: mondayOf(today), to: today };
    case "lastWeek": {
      const monday = addDays(mondayOf(today), -7);
      return { key, from: monday, to: addDays(monday, 6) };
    }
    case "thisMonth":
      return { key, from: firstOfMonth, to: today };
    case "lastMonth": {
      const lastDay = addDays(firstOfMonth, -1);
      return { key, from: `${lastDay.slice(0, 7)}-01`, to: lastDay };
    }
  }
}

/** Short label for the period button, e.g. "This week" or "3 Nov - 9 Nov 2026". */
export function periodLabel(p: Period): string {
  const preset = PRESETS.find((x) => x.key === p.key);
  if (preset) return preset.label;
  return rangeText(p);
}

/** The dates written out: "25 Nov 2026", or "24 Nov - 27 Nov 2026". */
export function rangeText(p: { from: string; to: string }): string {
  if (p.from === p.to) return formatDay(p.from);
  const [a, b] = [formatDay(p.from), formatDay(p.to)];
  // Drop the first year when both ends share it: "24 Nov - 27 Nov 2026"
  return p.from.slice(0, 4) === p.to.slice(0, 4) ? `${a.slice(0, -5)} - ${b}` : `${a} - ${b}`;
}
