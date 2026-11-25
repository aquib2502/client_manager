import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const sign = (secret: string, payload: string, version: string) =>
  createHmac("sha256", secret).update(`${payload}:${version}`).digest("base64url");

/** Fingerprint of the stored password hash: changing the password invalidates every session. */
export function passwordVersion(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

/** Token format: `<expiryMs>.<hmac>` — stateless, single user, so no claims needed. */
export function createSession(secret: string, now: number = Date.now(), version = ""): string {
  const payload = String(now + SESSION_MAX_AGE_SECONDS * 1000);
  return `${payload}.${sign(secret, payload, version)}`;
}

export function verifySession(
  secret: string,
  token: string,
  now: number = Date.now(),
  version = "",
): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, signature] = parts as [string, string];
  const expected = Buffer.from(sign(secret, payload, version));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  const expiry = Number(payload);
  return Number.isFinite(expiry) && expiry > now;
}
