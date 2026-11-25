import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { buildApp } from "../src/app";
import { setPassword } from "../src/auth/users";
import { createSession } from "../src/auth/session";

const SECRET = "t".repeat(40);
const PASSWORD = "correct-horse-battery";

const make = (secureCookies = false, trustProxy?: string | string[]) =>
  buildApp({ prisma, sessionSecret: SECRET, secureCookies, trustProxy });
type App = ReturnType<typeof make>;

const login = (app: App, password?: unknown) =>
  app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: password === undefined ? {} : { password },
  });

const cookieOf = (res: Awaited<ReturnType<typeof login>>) =>
  res.cookies.find((c) => c.name === "cm_session");

beforeEach(async () => {
  await prisma.user.deleteMany();
  await setPassword(prisma, PASSWORD);
});
afterAll(() => prisma.$disconnect());

describe("login", () => {
  it("sets a 30-day httpOnly SameSite=Lax cookie on success (no Secure flag in dev)", async () => {
    const res = await login(make(false), PASSWORD);
    expect(res.statusCode).toBe(200);
    const c = cookieOf(res)!;
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe("Lax");
    expect(c.maxAge).toBe(2592000);
    expect(c.secure).toBeFalsy();
  });

  it("sets the Secure flag when secureCookies is on", async () => {
    const res = await login(make(true), PASSWORD);
    expect(cookieOf(res)!.secure).toBe(true);
  });

  it("gives the same generic 401 for a wrong password and a missing password field", async () => {
    const app = make();
    const wrong = await login(app, "nope-nope-nope");
    const missing = await login(app);
    expect(wrong.statusCode).toBe(401);
    expect(missing.statusCode).toBe(401);
    expect(wrong.json()).toEqual({
      error: { code: "invalid_credentials", message: "Wrong password" },
    });
    expect(missing.json()).toEqual(wrong.json());
  });

  it("returns 503 not_configured when no password has been set", async () => {
    await prisma.user.deleteMany();
    const res = await login(make(), PASSWORD);
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe("not_configured");
  });

  it("allows 5 attempts a minute, then 429 even for the correct password", async () => {
    const app = make();
    for (let i = 0; i < 5; i++)
      expect((await login(app, "wrong-wrong-wrong")).statusCode).toBe(401);
    expect((await login(app, "wrong-wrong-wrong")).statusCode).toBe(429);
    expect((await login(app, PASSWORD)).statusCode).toBe(429);
  });
});

describe("session guard", () => {
  it("accepts the cookie issued at login on /api/auth/me", async () => {
    const app = make();
    const c = cookieOf(await login(app, PASSWORD))!;
    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { cm_session: c.value },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toEqual({ authenticated: true });
  });

  it("rejects no cookie, a tampered cookie, and a cookie signed with another secret", async () => {
    const app = make();
    const good = createSession(SECRET);
    const tampered = good.slice(0, -1) + (good.endsWith("A") ? "B" : "A");
    const foreign = createSession("z".repeat(40));
    for (const cookies of [undefined, { cm_session: tampered }, { cm_session: foreign }]) {
      const res = await app.inject({ method: "GET", url: "/api/auth/me", cookies });
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe("unauthenticated");
    }
  });

  it("keeps /api/health public and protects unknown /api routes", async () => {
    const app = make();
    expect((await app.inject({ method: "GET", url: "/api/health" })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/api/nope" })).statusCode).toBe(401);
  });

  it("clears the cookie on logout", async () => {
    const app = make();
    const c = cookieOf(await login(app, PASSWORD))!;
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      cookies: { cm_session: c.value },
    });
    expect(res.statusCode).toBe(200);
    const cleared = res.cookies.find((x) => x.name === "cm_session")!;
    expect(cleared.value).toBe("");
    expect(cleared.maxAge === 0 || cleared.expires!.getTime() < Date.now()).toBe(true);
  });
});

describe("review fixes", () => {
  it("does not let a percent-encoded path bypass the guard", async () => {
    const app = make();
    for (const url of ["/%61pi/auth/me", "/%61pi/nope", "/api/%61uth/me", "/api/auth/me/"]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode, url).toBe(401);
    }
  });

  it("keeps rate-limit buckets per client behind a trusted proxy", async () => {
    const app = make(false, "loopback");
    const attempt = (xff: string) =>
      app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { password: "wrong-wrong-wrong" },
        headers: { "x-forwarded-for": xff },
        remoteAddress: "127.0.0.1",
      });
    for (let i = 0; i < 5; i++) await attempt("198.51.100.1");
    expect((await attempt("198.51.100.1")).statusCode).toBe(429);
    expect((await attempt("198.51.100.2")).statusCode).toBe(401);
  });

  it("ignores X-Forwarded-For from an untrusted peer (cannot dodge the limit by spoofing)", async () => {
    const app = make(false, "loopback");
    const attempt = (xff: string) =>
      app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { password: "wrong-wrong-wrong" },
        headers: { "x-forwarded-for": xff },
        remoteAddress: "203.0.113.9",
      });
    for (let i = 0; i < 5; i++) await attempt(`10.0.0.${i}`);
    expect((await attempt("10.0.0.99")).statusCode).toBe(429);
  });

  it("ends existing sessions when the password is changed", async () => {
    const app = make();
    const c = cookieOf(await login(app, PASSWORD))!;
    const ok = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { cm_session: c.value },
    });
    expect(ok.statusCode).toBe(200);
    await setPassword(prisma, "a-brand-new-password");
    const after = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { cm_session: c.value },
    });
    expect(after.statusCode).toBe(401);
  });
});
