import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp());
});
beforeEach(() => wipeBusinessData());
afterAll(() => prisma.$disconnect());

const put = (payload: unknown) =>
  app.inject({ method: "PUT", url: "/api/settings", payload: payload as object, cookies });
const get = () => app.inject({ method: "GET", url: "/api/settings", cookies });

describe("settings", () => {
  it("defaults the window to 30 days", async () => {
    expect((await get()).json()).toEqual({ todayWindowDays: 30 });
  });

  it("saves and returns the window, at both ends of the allowed range", async () => {
    for (const n of [0, 5, 365]) {
      const res = await put({ todayWindowDays: n });
      expect(res.statusCode, String(n)).toBe(200);
      expect(res.json()).toEqual({ todayWindowDays: n });
      expect((await get()).json()).toEqual({ todayWindowDays: n });
    }
  });

  it("refuses anything that is not a whole number from 0 to 365 with a field error", async () => {
    for (const bad of [-1, 366, 1.5, "abc", "10", "", null, undefined, [3], {}]) {
      const res = await put({ todayWindowDays: bad });
      expect(res.statusCode, JSON.stringify(bad)).toBe(400);
      expect(res.json().error.fields.todayWindowDays).toBeTruthy();
    }
    expect((await put(undefined)).statusCode).toBe(400);
    expect((await get()).json()).toEqual({ todayWindowDays: 30 });
  });

  it("requires a session", async () => {
    expect((await app.inject({ method: "GET", url: "/api/settings" })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "PUT", url: "/api/settings", payload: { todayWindowDays: 5 } }))
        .statusCode,
    ).toBe(401);
  });
});
