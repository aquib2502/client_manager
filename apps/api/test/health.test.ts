import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { buildApp } from "../src/app";

afterAll(() => prisma.$disconnect());

describe("GET /api/health", () => {
  it("reports ok when the database answers", async () => {
    const app = buildApp({ prisma });
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true, db: "up" });
  });

  it("returns 503 when the database is down, and keeps serving", async () => {
    const down = { $queryRaw: () => Promise.reject(new Error("connection refused: secret-host")) };
    const app = buildApp({ prisma: down as never });
    const first = await app.inject({ method: "GET", url: "/api/health" });
    expect(first.statusCode).toBe(503);
    expect(first.json()).toEqual({ ok: false, db: "down" });
    expect(first.body).not.toContain("secret-host");
    const second = await app.inject({ method: "GET", url: "/api/health" });
    expect(second.statusCode).toBe(503);
  });

  it("returns JSON 404 for unknown routes", async () => {
    const app = buildApp({ prisma });
    const res = await app.inject({ method: "GET", url: "/api/nope" });
    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toContain("application/json");
  });
});
