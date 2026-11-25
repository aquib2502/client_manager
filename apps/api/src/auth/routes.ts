import cookie from "@fastify/cookie";
import fp from "fastify-plugin";
import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { verifyPassword } from "./password";
import { createSession, passwordVersion, verifySession, SESSION_MAX_AGE_SECONDS } from "./session";
import { getPasswordHash } from "./users";

export interface AuthDeps {
  prisma: Pick<PrismaClient, "user">;
  sessionSecret: string;
  secureCookies: boolean;
}

const COOKIE = "cm_session";
const PUBLIC = new Set(["GET /api/health", "POST /api/auth/login"]);
const err = (code: string, message: string) => ({ error: { code, message } });

async function register(app: FastifyInstance, deps: AuthDeps): Promise<void> {
  await app.register(cookie);
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () => ({
      statusCode: 429,
      ...err("rate_limited", "Too many attempts. Try again in a minute."),
    }),
  });

  // Decide from the matched route pattern, never from the raw URL: the router decodes
  // percent-escapes (/%61pi/...), so raw-URL checks can be bypassed. No matched route = protected.
  app.addHook("onRequest", async (req, reply) => {
    const route = req.routeOptions?.url;
    if (route && PUBLIC.has(`${req.method} ${route}`)) return;
    const token = req.cookies[COOKIE];
    const hash = token ? await getPasswordHash(deps.prisma) : null;
    if (
      !token ||
      !hash ||
      !verifySession(deps.sessionSecret, token, Date.now(), passwordVersion(hash))
    ) {
      return reply.code(401).send(err("unauthenticated", "Please log in"));
    }
  });

  app.post(
    "/api/auth/login",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const hash = await getPasswordHash(deps.prisma);
      if (!hash) {
        return reply
          .code(503)
          .send(err("not_configured", "App not set up yet. Run set-password on the server."));
      }
      const password = (req.body as { password?: unknown } | null)?.password;
      if (typeof password !== "string" || !(await verifyPassword(hash, password))) {
        return reply.code(401).send(err("invalid_credentials", "Wrong password"));
      }
      reply.setCookie(
        COOKIE,
        createSession(deps.sessionSecret, Date.now(), passwordVersion(hash)),
        {
          httpOnly: true,
          sameSite: "lax",
          secure: deps.secureCookies,
          path: "/",
          maxAge: SESSION_MAX_AGE_SECONDS,
        },
      );
      return { ok: true };
    },
  );

  app.post("/api/auth/logout", async (_req, reply) => {
    reply.clearCookie(COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/api/auth/me", async () => ({ authenticated: true }));
}

/** Not encapsulated, so the guard hook also covers the 404 handler. */
export const registerAuth = fp(register, { name: "cm-auth" });
