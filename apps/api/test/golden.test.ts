import { existsSync, readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { COLUMNS } from "../src/import/columns";
import { authedApp, wipeBusinessData } from "./helpers";
import { multipartBody } from "./workbook";

// The golden test uses the owner's REAL workbook. It is never copied into the repository: it is read
// from CM_GOLDEN_XLSX or the default path, and the whole file is skipped when it is not there.
const GOLDEN = process.env.CM_GOLDEN_XLSX ?? "E:/Asif_Renewal 2026.xlsx";
const present = existsSync(GOLDEN);

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => new Date("2026-11-25T10:00:00Z") }));
  if (present) await wipeBusinessData();
});
afterAll(async () => {
  if (present) await wipeBusinessData();
  await prisma.$disconnect();
});

const commit = async (file: Buffer) => {
  const { payload, headers } = multipartBody(file);
  const res = await app.inject({
    method: "POST",
    url: "/api/import/commit",
    payload,
    headers,
    cookies,
  });
  expect(res.statusCode).toBe(200);
  return res.json();
};
const sheetOf = async (file: Buffer) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file as unknown as ArrayBuffer);
  return wb.worksheets[0]!;
};
const plain = (v: ExcelJS.CellValue) => {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string") return v.trim();
  return v;
};
const policyNoCol = COLUMNS.findIndex((c) => c.header === "Policy No") + 1;
const bySheet = (ws: ExcelJS.Worksheet) => {
  const map = new Map<string, unknown[]>();
  for (let r = 2; r <= ws.rowCount; r++) {
    map.set(
      String(ws.getRow(r).getCell(policyNoCol).value),
      COLUMNS.map((_, i) => plain(ws.getRow(r).getCell(i + 1).value)),
    );
  }
  return map;
};

describe.skipIf(!present)("the real workbook", () => {
  it("imports all 79 policies, exports them, and every cell matches the original", async () => {
    const original = readFileSync(GOLDEN);
    const report = await commit(original);
    expect(report.skipped).toEqual([]);
    expect(report.created.policies).toBe(79);
    expect(await prisma.policy.count()).toBe(79);

    const res = await app.inject({ method: "GET", url: "/api/export/policies.xlsx", cookies });
    const a = bySheet(await sheetOf(original));
    const b = bySheet(await sheetOf(res.rawPayload));
    expect(b.size).toBe(a.size);

    // Where the real file contradicts itself, the import keeps the first value and warns.
    const col = (h: string) => COLUMNS.findIndex((c) => c.header === h);
    const regCol = col("Vehicle Reg No");
    const sharedReg = new Map<string, unknown[][]>();
    for (const r of a.values()) {
      const reg = String(r[regCol] ?? "")
        .split(" ")
        .join("")
        .toUpperCase();
      if (reg && !reg.startsWith("NEW")) sharedReg.set(reg, [...(sharedReg.get(reg) ?? []), r]);
    }
    const vehicleHeaders = new Set(
      COLUMNS.filter((c) => c.target?.startsWith("vehicle.")).map((c) => c.header),
    );
    vehicleHeaders.delete("Vehicle Reg No");
    const clientFill = new Set(["Mobile No", "Email ID"]);

    const problems: string[] = [];
    let explained = 0;
    for (const [policyNo, expected] of a) {
      const got = b.get(policyNo);
      if (!got) {
        problems.push(`missing policy ${policyNo}`);
        continue;
      }
      COLUMNS.forEach((def, i) => {
        if (def.header === "Sr. No") return; // regenerated on export
        const want = expected[i];
        const have = got[i];
        // a phone number stored as text in the original comes back as the same digits
        if (want === have || (want !== null && have !== null && String(want) === String(have)))
          return;
        // 1) a row without phone/email joins the same-named client, which has them on another row
        if (clientFill.has(def.header) && want === null && have !== null) return void explained++;
        // 2) the same registration number on two rows with different details: first row wins
        if (vehicleHeaders.has(def.header)) {
          const reg = String(expected[regCol] ?? "")
            .split(" ")
            .join("")
            .toUpperCase();
          const values = new Set((sharedReg.get(reg) ?? []).map((r) => String(r[i])));
          if (values.size > 1) return void explained++;
        }
        problems.push(
          `${policyNo} / ${def.header}: ${JSON.stringify(want)} -> ${JSON.stringify(have)}`,
        );
      });
    }
    // the file really does contain such cases, and the import told the owner about them
    expect(explained).toBeGreaterThan(0);
    expect(report.warnings.length).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  it("importing the exported file again changes nothing", async () => {
    const res = await app.inject({ method: "GET", url: "/api/export/policies.xlsx", cookies });
    const before = { clients: await prisma.client.count(), policies: await prisma.policy.count() };
    const report = await commit(res.rawPayload);
    expect(report.created).toEqual({ clients: 0, vehicles: 0, policies: 0 });
    expect(report.updated).toEqual({ policies: 0 });
    expect(report.unchanged).toBe(79);
    expect({ clients: await prisma.client.count(), policies: await prisma.policy.count() }).toEqual(
      before,
    );
  });

  it("keeps customers who share a phone number as separate clients (6 shared numbers in the real file)", async () => {
    const rows = await prisma.client.findMany({
      where: { mobile: { not: null } },
      select: { mobile: true, name: true },
    });
    const namesPerMobile = new Map<string, Set<string>>();
    for (const r of rows)
      (
        namesPerMobile.get(r.mobile!) ?? namesPerMobile.set(r.mobile!, new Set()).get(r.mobile!)!
      ).add(r.name);
    expect([...namesPerMobile.values()].filter((s) => s.size > 1).length).toBeGreaterThan(0);
    expect(await prisma.client.count()).toBe(76); // 76 distinct customer names in the file
  });
});
