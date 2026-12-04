import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { todayIso } from "@cm/shared";
import { buildPoliciesWorkbook } from "./build";
import { buildDealsWorkbook } from "./deals";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function registerExportRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  now: () => Date,
  timeZone: string,
): void {
  const send = (name: string, build: (db: PrismaClient) => Promise<Buffer>) => {
    app.get(`/api/export/${name}.xlsx`, async (_req, reply) => {
      const file = await build(db);
      return reply
        .header("Content-Type", XLSX)
        .header(
          "Content-Disposition",
          `attachment; filename="${name}-${todayIso(now(), timeZone)}.xlsx"`,
        )
        .send(file);
    });
  };
  send("policies", buildPoliciesWorkbook);
  send("deals", buildDealsWorkbook);
}
