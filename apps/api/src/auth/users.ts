import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "./password";

export const MIN_PASSWORD_LENGTH = 10;

type Db = Pick<PrismaClient, "user">;

export async function getPasswordHash(db: Db): Promise<string | null> {
  const user = await db.user.findFirst({ orderBy: { createdAt: "asc" } });
  return user?.passwordHash ?? null;
}

/** Single-user app: creates the one user, or replaces its password. */
export async function setPassword(db: Db, plain: string): Promise<void> {
  if (plain.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  const passwordHash = await hashPassword(plain);
  const existing = await db.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (existing) {
    await db.user.update({ where: { id: existing.id }, data: { passwordHash } });
  } else {
    await db.user.create({ data: { passwordHash } });
  }
}
