import Fastify, { type FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { registerAuth } from "./auth/routes";

export interface AppDeps {
  prisma: Pick<PrismaClient, "$queryRaw" | "user">;
  sessionSecret: string;
  secureCookies: boolean;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { prisma } = deps;
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });

  app.register(registerAuth, deps);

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
