import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const sign = (secret: string, payload: string) =>
  createHmac("sha256", secret).update(payload).digest("base64url");

/** Token format: `<expiryMs>.<hmac>` — stateless, single user, so no claims needed. */
export function createSession(secret: string, now: number = Date.now()): string {
  const payload = String(now + SESSION_MAX_AGE_SECONDS * 1000);
  return `${payload}.${sign(secret, payload)}`;
}

export function verifySession(secret: string, token: string, now: number = Date.now()): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, signature] = parts as [string, string];
  const expected = Buffer.from(sign(secret, payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  const expiry = Number(payload);
  return Number.isFinite(expiry) && expiry > now;
}
