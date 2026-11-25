import type { PrismaClient } from "@prisma/client";

export const WINDOW_KEY = "today_window_days";
export const DEFAULT_WINDOW_DAYS = 30;

/** How many days ahead "due soon" looks. Setting is an integer 0-365; anything else falls back to 30. */
export async function windowDays(db: Pick<PrismaClient, "setting">): Promise<number> {
  const setting = await db.setting.findUnique({ where: { key: WINDOW_KEY } });
  const n = Number(setting?.value);
  return Number.isInteger(n) && n >= 0 && n <= 365 ? n : DEFAULT_WINDOW_DAYS;
}
