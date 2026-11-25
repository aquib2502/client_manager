import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { todayIso } from "@cm/shared";
import { buildPoliciesWorkbook } from "./build";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function registerExportRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  now: () => Date,
  timeZone: string,
): void {
  app.get("/api/export/policies.xlsx", async (_req, reply) => {
    const file = await buildPoliciesWorkbook(db);
    return reply
      .header("Content-Type", XLSX)
      .header(
        "Content-Disposition",
        `attachment; filename="policies-${todayIso(now(), timeZone)}.xlsx"`,
      )
      .send(file);
  });
}
