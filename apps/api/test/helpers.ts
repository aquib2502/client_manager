import { prisma } from "../src/db";
import { buildApp } from "../src/app";
import { passwordVersion, createSession } from "../src/auth/session";
import { getPasswordHash, setPassword } from "../src/auth/users";

export const SECRET = "h".repeat(40);

/** An app plus a valid session cookie for the single user (creates the user if needed). */
export async function authedApp(opts: { now?: () => Date; uploadDir?: string } = {}) {
  if (!(await getPasswordHash(prisma))) await setPassword(prisma, "test-password-123");
  const hash = (await getPasswordHash(prisma))!;
  const app = buildApp({
    prisma,
    sessionSecret: SECRET,
    secureCookies: false,
    now: opts.now,
    uploadDir: opts.uploadDir,
  });
  const cookies = { cm_session: createSession(SECRET, Date.now(), passwordVersion(hash)) };
  return { app, cookies };
}

export const NIL_UUID = "00000000-0000-4000-8000-000000000000";

/** Remove all business rows, children first. */
export async function wipeBusinessData() {
  await prisma.attachment.deleteMany();
  await prisma.dealExpense.deleteMany();
  await prisma.vehicleDeal.deleteMany();
  await prisma.followUp.deleteMany();
  await prisma.policy.updateMany({ data: { renewalOfId: null } });
  await prisma.policy.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.client.deleteMany();
  await prisma.setting.deleteMany();
}
