import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { validationError } from "../http";
import { WINDOW_KEY, windowDays } from "./window";

const bodySchema = z.object({
  todayWindowDays: z
    .number({ message: "Enter a whole number from 0 to 365" })
    .int("Enter a whole number from 0 to 365")
    .min(0, "Enter a whole number from 0 to 365")
    .max(365, "Enter a whole number from 0 to 365"),
});

export function registerSettingsRoutes(app: FastifyInstance, db: PrismaClient): void {
  app.get("/api/settings", async () => ({ todayWindowDays: await windowDays(db) }));

  app.put("/api/settings", async (req, reply) => {
    const parsed = bodySchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(reply, parsed.error);
    const value = String(parsed.data.todayWindowDays);
    await db.setting.upsert({
      where: { key: WINDOW_KEY },
      create: { key: WINDOW_KEY, value },
      update: { value },
    });
    return { todayWindowDays: parsed.data.todayWindowDays };
  });
}
