import { resolve } from "node:path";
import multipart from "@fastify/multipart";
import Fastify, { type FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { registerAuth } from "./auth/routes";
import { registerClientRoutes } from "./clients/routes";
import { registerVehicleRoutes } from "./vehicles/routes";
import { registerPolicyRoutes } from "./policies/routes";
import { registerFollowUpRoutes } from "./policies/followups";
import { registerRenewRoute } from "./policies/renew";
import { registerTodayRoutes } from "./today/routes";
import { registerStatsRoutes } from "./stats/routes";
import { registerSettingsRoutes } from "./settings/routes";
import { registerImportRoutes } from "./import/routes";
import { registerAttachmentRoutes } from "./attachments/routes";
import { MAX_ATTACHMENT_BYTES } from "./attachments/store";
import { registerExportRoutes } from "./export/routes";
import { registerDealRoutes } from "./deals/routes";
import { registerExpenseRoutes } from "./deals/expenses";

export interface AppDeps {
  prisma: PrismaClient;
  sessionSecret: string;
  secureCookies: boolean;
  /** Which proxy hops to trust for the client IP (rate limiting). Default: loopback only. */
  trustProxy?: string | string[];
  /** Clock, so tests can fix "today". */
  now?: () => Date;
  /** IANA zone that defines "today" (default Asia/Kolkata). */
  timeZone?: string;
  /** Where photos and documents are stored (default: ./uploads). */
  uploadDir?: string;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { prisma } = deps;
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    trustProxy: deps.trustProxy ?? "loopback",
  });

  app.register(registerAuth, deps);

  registerVehicleRoutes(app, prisma);
  const now = deps.now ?? (() => new Date());
  const timeZone = deps.timeZone ?? "Asia/Kolkata";
  registerClientRoutes(app, prisma, now, timeZone);
  registerPolicyRoutes(app, prisma, now, timeZone);
  registerFollowUpRoutes(app, prisma, now, timeZone);
  registerTodayRoutes(app, prisma, now, timeZone);
  registerStatsRoutes(app, prisma, now, timeZone);
  registerSettingsRoutes(app, prisma);
  registerAttachmentRoutes(app, prisma, deps.uploadDir ?? resolve("uploads"), now);
  registerDealRoutes(app, prisma);
  registerExpenseRoutes(app, prisma, now, timeZone);
  registerExportRoutes(app, prisma, now, timeZone);
  app.register(multipart, { limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 } });
  app.register(async (scope) => registerImportRoutes(scope, prisma));
  registerRenewRoute(app, prisma);

  app.get("/api/health", async (_req, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { ok: true, db: "up" };
    } catch (err) {
      app.log.error({ err }, "health check: database unreachable");
      return reply.code(503).send({ ok: false, db: "down" });
    }
  });

  return app;
}
