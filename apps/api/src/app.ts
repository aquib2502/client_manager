import Fastify, { type FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { registerAuth } from "./auth/routes";
import { registerClientRoutes } from "./clients/routes";
import { registerVehicleRoutes } from "./vehicles/routes";

export interface AppDeps {
  prisma: Pick<PrismaClient, "$queryRaw" | "user" | "client" | "vehicle">;
  sessionSecret: string;
  secureCookies: boolean;
  /** Which proxy hops to trust for the client IP (rate limiting). Default: loopback only. */
  trustProxy?: string | string[];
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
