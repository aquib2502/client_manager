import Fastify, { type FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { registerAuth } from "./auth/routes";
import { registerClientRoutes } from "./clients/routes";
import { registerVehicleRoutes } from "./vehicles/routes";
import { registerPolicyRoutes } from "./policies/routes";

export interface AppDeps {
  prisma: PrismaClient;
  sessionSecret: string;
  secureCookies: boolean;
  /** Which proxy hops to trust for the client IP (rate limiting). Default: loopback only. */
  trustProxy?: string | string[];
  /** Clock, so tests can fix "today". */
  now?: () => Date;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { prisma } = deps;
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    trustProxy: deps.trustProxy ?? "loopback",
  });

  app.register(registerAuth, deps);

  registerClientRoutes(app, prisma);
  registerVehicleRoutes(app, prisma);
  registerPolicyRoutes(app, prisma, deps.now ?? (() => new Date()));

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
