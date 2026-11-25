import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { getPasswordHash, setPassword } from "../src/auth/users";
import { verifyPassword } from "../src/auth/password";

const prisma = new PrismaClient();

beforeEach(async () => {
  await prisma.user.deleteMany();
});
afterAll(() => prisma.$disconnect());

describe("single-user store", () => {
  it("has no password until one is set", async () => {
    expect(await getPasswordHash(prisma)).toBeNull();
  });

  it("stores a hash, not the plain password", async () => {
    await setPassword(prisma, "a-long-enough-password");
    const hash = await getPasswordHash(prisma);
    expect(hash).not.toBeNull();
    expect(hash).not.toContain("a-long-enough-password");
    expect(await verifyPassword(hash!, "a-long-enough-password")).toBe(true);
  });

  it("keeps exactly one user when the password is changed", async () => {
    await setPassword(prisma, "first-password-123");
    await setPassword(prisma, "second-password-456");
    expect(await prisma.user.count()).toBe(1);
    const hash = await getPasswordHash(prisma);
    expect(await verifyPassword(hash!, "second-password-456")).toBe(true);
    expect(await verifyPassword(hash!, "first-password-123")).toBe(false);
  });

  it("refuses a password shorter than 10 characters and writes nothing", async () => {
    await expect(setPassword(prisma, "123456789")).rejects.toThrow(/10/);
    expect(await prisma.user.count()).toBe(0);
  });
});
