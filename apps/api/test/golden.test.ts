import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";
import { multipartBody } from "./workbook";

// These tests use the owner's REAL workbooks. They are never copied into the repository, and each
// block is skipped when its file is not there. Messages hold counts only, never customer data.
const OLD = process.env.CM_GOLDEN_XLSX ?? "E:/Asif_Renewal 2026.xlsx";
const NEW =
  process.env.CM_GOLDEN_NEW_XLSX ??
  "C:/Users/maharaja/OneDrive/Desktop/ASIF SAMPLE DATA 2026 DEC.xlsx";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp());
});
afterAll(async () => {
  if (existsSync(OLD) || existsSync(NEW)) await wipeBusinessData();
  await prisma.$disconnect();
});

const commit = async (file: Buffer) => {
  const { payload, headers } = multipartBody(file);
  const res = await app.inject({ method: "POST", url: "/api/import/commit", payload, headers, cookies });
  expect(res.statusCode).toBe(200);
  return res.json();
};
const exportFile = async () =>
  (await app.inject({ method: "GET", url: "/api/export/policies.xlsx", cookies })).rawPayload;

for (const [label, path, rows] of [
  ["old sheet", OLD, 79],
  ["new sheet", NEW, 2],
] as const) {
  describe.skipIf(!existsSync(path))(`the real ${label}`, () => {
    it("imports every filled row, and importing the export again creates nothing", async () => {
      await wipeBusinessData();
      const first = await commit(readFileSync(path));
      expect(first.skipped.length).toBe(0);
      expect(first.ignoredColumns.length).toBe(0);
      expect(first.created.policies).toBe(rows);

      const again = await commit(await exportFile());
      expect(again.skipped.length).toBe(0);
      expect(again.created).toEqual({ clients: 0, vehicles: 0, policies: 0 });
      expect(await prisma.policy.count()).toBe(rows);
    });
  });
}
