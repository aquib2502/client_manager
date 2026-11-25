import { describe, expect, it } from "vitest";
import { login, logout, me, safeNext } from "./api";

const reply = (status: number, body: unknown = {}) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const boom = (async () => {
  throw new Error("network");
}) as unknown as typeof fetch;

describe("login", () => {
  it("succeeds on 200", async () => {
    expect(await login("pw", reply(200, { ok: true }))).toEqual({ ok: true });
  });
  it("maps 401 to Wrong password", async () => {
    expect(await login("pw", reply(401))).toEqual({ ok: false, message: "Wrong password" });
  });
  it("maps 429 to a wait message", async () => {
    expect(await login("pw", reply(429))).toEqual({
      ok: false,
      message: "Too many attempts. Try again in a minute.",
    });
  });
  it("maps 503 to the not-set-up message", async () => {
    expect(await login("pw", reply(503))).toEqual({
      ok: false,
      message: "App not set up yet. Run set-password on the server.",
    });
  });
  it("maps a network failure to a connection message", async () => {
    expect(await login("pw", boom)).toEqual({
      ok: false,
      message: "Can't reach the server. Check your connection.",
    });
  });
  it("maps an unexpected status (e.g. HTML 502) to the connection message", async () => {
    const html = (async () => new Response("<html>", { status: 502 })) as unknown as typeof fetch;
    expect((await login("pw", html)).ok).toBe(false);
  });
});

describe("me / logout", () => {
  it("me is true on 200, false on 401 and on network failure", async () => {
    expect(await me(reply(200, { authenticated: true }))).toBe(true);
    expect(await me(reply(401))).toBe(false);
    expect(await me(boom)).toBe(false);
  });
  it("logout never throws", async () => {
    await expect(logout(boom)).resolves.toBeUndefined();
  });
});

describe("safeNext", () => {
  it("allows same-site paths only", () => {
    expect(safeNext("/clients")).toBe("/clients");
    expect(safeNext("/clients?x=1")).toBe("/clients?x=1");
    expect(safeNext("//evil.com")).toBe("/today");
    expect(safeNext("https://evil.com")).toBe("/today");
    expect(safeNext("/" + String.fromCharCode(92) + "evil.com")).toBe("/today");
    expect(safeNext(null)).toBe("/today");
    for (const code of [9, 10, 13, 32, 0]) {
      expect(safeNext("/" + String.fromCharCode(code) + "/evil.com"), "char " + code).toBe(
        "/today",
      );
    }
  });
});
