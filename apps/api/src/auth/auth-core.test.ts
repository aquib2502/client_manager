import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";
import { createSession, verifySession, SESSION_MAX_AGE_SECONDS } from "./session";

const SECRET = "s".repeat(40);

describe("password", () => {
  it("hashes and verifies", async () => {
    const hash = await hashPassword("correct horse");
    expect(hash).not.toContain("correct horse");
    expect(await verifyPassword(hash, "correct horse")).toBe(true);
    expect(await verifyPassword(hash, "wrong")).toBe(false);
  });
  it("returns false for a malformed hash instead of throwing", async () => {
    expect(await verifyPassword("garbage", "x")).toBe(false);
  });
});

describe("session", () => {
  const now = 1_700_000_000_000;
  it("verifies a fresh token", () => {
    expect(verifySession(SECRET, createSession(SECRET, now), now)).toBe(true);
  });
  it("expires after 30 days", () => {
    const token = createSession(SECRET, now);
    expect(SESSION_MAX_AGE_SECONDS).toBe(2592000);
    expect(verifySession(SECRET, token, now + SESSION_MAX_AGE_SECONDS * 1000 - 1000)).toBe(true);
    expect(verifySession(SECRET, token, now + SESSION_MAX_AGE_SECONDS * 1000 + 1000)).toBe(false);
  });
  it("rejects a tampered token", () => {
    const token = createSession(SECRET, now);
    const flipped = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
    expect(verifySession(SECRET, flipped, now)).toBe(false);
  });
  it("rejects a token signed with another secret", () => {
    expect(verifySession(SECRET, createSession("o".repeat(40), now), now)).toBe(false);
  });
  it("rejects junk", () => {
    expect(verifySession(SECRET, "", now)).toBe(false);
    expect(verifySession(SECRET, "a.b.c", now)).toBe(false);
  });
});
