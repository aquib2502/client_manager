// Calendar days travel as "YYYY-MM-DD" strings. All arithmetic is UTC so the user's time zone
// and daylight-saving changes can never shift a date.

const isDigit = (ch: string | undefined) => ch !== undefined && ch >= "0" && ch <= "9";

function parts(day: string): [number, number, number] | null {
  if (day.length !== 10 || day[4] !== "-" || day[7] !== "-") return null;
  const digits = [...day].filter((_, i) => i !== 4 && i !== 7);
  if (!digits.every(isDigit)) return null;
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const d = Number(day.slice(8, 10));
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d)
    return null;
  return [y, m, d];
}

export function isValidDay(day: string): boolean {
  return parts(day) !== null;
}

const format = (date: Date) => date.toISOString().slice(0, 10);

function must(day: string): [number, number, number] {
  const p = parts(day);
  if (!p) throw new Error(`Invalid day: ${day}`);
  return p;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = must(day);
  return format(new Date(Date.UTC(y, m - 1, d + n)));
}

/** Same month and day `years` later; Feb 29 becomes Feb 28 when the target year is not a leap year. */
export function addYearsClamped(day: string, years: number): string {
  const [y, m, d] = must(day);
  const target = new Date(Date.UTC(y + years, m - 1, d));
  if (target.getUTCMonth() !== m - 1) return format(new Date(Date.UTC(y + years, m - 1, d - 1)));
  return format(target);
}

/** The calendar day at `now` in `timeZone` (undefined = the device own zone, which is right in the browser). */
export function todayIso(now: Date = new Date(), timeZone?: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Dates of the next policy term: starts the day after this one ends, runs one year. */
export function renewalDates(prev: {
  endDate?: string | null;
  dueDate?: string | null;
}): { startDate: string; endDate: string; dueDate: string } | null {
  const end = prev.endDate ?? prev.dueDate ?? null;
  if (!end) return null;
  const endDate = addYearsClamped(end, 1);
  return { startDate: addDays(end, 1), endDate, dueDate: endDate };
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = must(from);
  const [ty, tm, td] = must(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}
