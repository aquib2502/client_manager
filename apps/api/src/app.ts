import Fastify, { type FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";

export interface AppDeps {
  prisma: Pick<PrismaClient, "$queryRaw">;
}

export function buildApp({ prisma }: AppDeps): FastifyInstance {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });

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
