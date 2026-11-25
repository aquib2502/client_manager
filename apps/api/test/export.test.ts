import ExcelJS from "exceljs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { parseWorkbook } from "../src/import/parse";
import { authedApp, wipeBusinessData } from "./helpers";
import { HEADERS, makeWorkbook, multipartBody, row } from "./workbook";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => new Date("2026-11-25T10:00:00Z") }));
});
beforeEach(() => wipeBusinessData());
afterAll(() => prisma.$disconnect());

const importRows = async (rows: unknown[][]) => {
  const { payload, headers } = multipartBody(await makeWorkbook(rows));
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
const download = () => app.inject({ method: "GET", url: "/api/export/policies.xlsx", cookies });
const readSheet = async (buffer: Buffer) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  return wb.worksheets[0]!;
};
const exported = async () => {
  const res = await download();
  expect(res.statusCode).toBe(200);
  return readSheet(res.rawPayload);
};
const dataRow = (ws: ExcelJS.Worksheet, n: number) =>
  HEADERS.map((_, i) => ws.getRow(n).getCell(i + 1).value);
const isoOrValue = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

describe("export", () => {
  it("answers with a downloadable xlsx", async () => {
    const res = await download();
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(res.headers["content-disposition"]).toBe(
      'attachment; filename="policies-2026-11-25.xlsx"',
    );
  });

  it("an empty database gives a valid workbook with only the 46 headers, exactly as in the original", async () => {
    const ws = await exported();
    expect(ws.rowCount).toBe(1);
    const headers = ws.getRow(1).values as unknown[];
    expect(headers.slice(1, 47)).toEqual(HEADERS);
    expect(HEADERS).toHaveLength(46);
    expect(HEADERS.filter((h) => h === "Status")).toHaveLength(2);
    expect(HEADERS).toContain("Remarks "); // trailing space kept
  });

  it("writes every field into its own column with the original formats", async () => {
    await importRows([row()]);
    const ws = await exported();
    expect(ws.rowCount).toBe(2);
    const expected = row();
    const actual = dataRow(ws, 2);
    HEADERS.forEach((h, i) => {
      expect(isoOrValue(actual[i]), `${h} (column ${i + 1})`).toEqual(isoOrValue(expected[i]));
    });
    const col = (h: string) => HEADERS.indexOf(h) + 1;
    expect(ws.getRow(2).getCell(col("Due Date")).numFmt).toBe("mm-dd-yy");
    expect(ws.getRow(2).getCell(col("Login Date")).numFmt).toBe("mm-dd-yy");
    expect(ws.getRow(2).getCell(col("Due Month")).numFmt).toBe("mmm-yy");
  });

  it("numbers Sr. No 1..n in due-date order and derives Due Month from the due date", async () => {
    await importRows([
      row({
        "Policy No": "C",
        "Due Date": new Date(Date.UTC(2026, 2, 15)),
        "Customer Name": "C Person",
        "Mobile No": 9000000003,
        "Vehicle Reg No": "MH01AA0003",
      }),
      row({
        "Policy No": "A",
        "Due Date": new Date(Date.UTC(2026, 0, 2)),
        "Customer Name": "A Person",
        "Mobile No": 9000000001,
        "Vehicle Reg No": "MH01AA0001",
      }),
      row({
        "Policy No": "B",
        "Due Date": new Date(Date.UTC(2026, 1, 20)),
        "Customer Name": "B Person",
        "Mobile No": 9000000002,
        "Vehicle Reg No": "MH01AA0002",
      }),
    ]);
    const ws = await exported();
    const get = (n: number, h: string) =>
      isoOrValue(ws.getRow(n).getCell(HEADERS.indexOf(h) + 1).value);
    expect([2, 3, 4].map((n) => get(n, "Policy No"))).toEqual(["A", "B", "C"]);
    expect([2, 3, 4].map((n) => get(n, "Sr. No"))).toEqual([1, 2, 3]);
    expect([2, 3, 4].map((n) => get(n, "Due Month"))).toEqual([
      "2026-01-01",
      "2026-02-01",
      "2026-03-01",
    ]);
  });

  it("leaves out deleted policies and policies of deleted clients", async () => {
    await importRows([
      row({
        "Policy No": "KEEP",
        "Customer Name": "Keep Me",
        "Mobile No": 9000000001,
        "Vehicle Reg No": "MH01AA0001",
      }),
      row({
        "Policy No": "DEL",
        "Customer Name": "Deleted Policy",
        "Mobile No": 9000000002,
        "Vehicle Reg No": "MH01AA0002",
      }),
      row({
        "Policy No": "GONE",
        "Customer Name": "Deleted Client",
        "Mobile No": 9000000003,
        "Vehicle Reg No": "MH01AA0003",
      }),
    ]);
    await prisma.policy.update({ where: { policyNo: "DEL" }, data: { deletedAt: new Date() } });
    await prisma.client.updateMany({
      where: { name: "Deleted Client" },
      data: { deletedAt: new Date() },
    });
    const ws = await exported();
    expect(ws.rowCount).toBe(2);
    expect(ws.getRow(2).getCell(HEADERS.indexOf("Policy No") + 1).value).toBe("KEEP");
  });

  it("keeps emoji, long text and formula-looking text as plain text", async () => {
    const long = `=1+1 ${"x".repeat(2000)}`;
    await importRows([row({ "Customer Name": "Ravi \u{1F697}", "Remarks ": long })]);
    const ws = await exported();
    const name = ws.getRow(2).getCell(HEADERS.indexOf("Customer Name") + 1).value;
    const notes = ws.getRow(2).getCell(HEADERS.indexOf("Remarks ") + 1).value;
    expect(name).toBe("Ravi \u{1F697}");
    expect(typeof notes).toBe("string");
    expect(notes).toBe(long);
  });

  it("writes renewal status in the workbook's words", async () => {
    await importRows(
      ["follow_up", "promised", "renewed", "lost", "other"].map((s, i) =>
        row({
          "Policy No": `S-${i}`,
          "Customer Name": `Status ${i}`,
          "Mobile No": 9000000100 + i,
          "Vehicle Reg No": `MH01AA010${i}`,
        }),
      ),
    );
    const order = ["follow_up", "promised", "renewed", "lost", "other"] as const;
    for (const [i, status] of order.entries()) {
      await prisma.policy.update({
        where: { policyNo: `S-${i}` },
        data: { renewalStatus: status },
      });
    }
    const ws = await exported();
    const statuses = [2, 3, 4, 5, 6].map(
      (n) => ws.getRow(n).getCell(HEADERS.lastIndexOf("Status") + 1).value,
    );
    expect(statuses.sort()).toEqual(["follow up", "lost", "other", "promised", "renewed"]);
  });

  it("requires a session", async () => {
    expect((await app.inject({ method: "GET", url: "/api/export/policies.xlsx" })).statusCode).toBe(
      401,
    );
  });
});

describe("cars that are not registered yet", () => {
  it("exports the placeholder text exactly, and two such cars stay two vehicles", async () => {
    await importRows([
      row({
        "Policy No": "N-1",
        "Customer Name": "New Car One",
        "Mobile No": 9000000001,
        "Vehicle Reg No": "NEW MUMBAI MH 47",
        VehicleMakeModel: "LEXUS RX 350H",
        "Chassis No": "CHASSIS-1",
      }),
      row({
        "Policy No": "N-2",
        "Customer Name": "New Car Two",
        "Mobile No": 9000000002,
        "Vehicle Reg No": "NEW MUMBAI MH 47",
        VehicleMakeModel: "LEXUS ES 300",
        "Chassis No": "CHASSIS-2",
      }),
    ]);
    expect(await prisma.vehicle.count()).toBe(2);
    const ws = await exported();
    const col = (h: string) => HEADERS.indexOf(h) + 1;
    const cells = [2, 3].map((n) => ({
      reg: ws.getRow(n).getCell(col("Vehicle Reg No")).value,
      model: ws.getRow(n).getCell(col("VehicleMakeModel")).value,
      chassis: ws.getRow(n).getCell(col("Chassis No")).value,
    }));
    expect(cells.map((c) => c.reg)).toEqual(["NEW MUMBAI MH 47", "NEW MUMBAI MH 47"]);
    expect(cells.map((c) => c.model).sort()).toEqual(["LEXUS ES 300", "LEXUS RX 350H"]);
    expect(cells.map((c) => c.chassis).sort()).toEqual(["CHASSIS-1", "CHASSIS-2"]);
  });
});

describe("round trip", () => {
  const varied = () => [
    row(),
    row({
      "Customer Name": "No Phone Person",
      "Mobile No": null,
      "Email ID": null,
      "Policy No": "RT-2",
      "Vehicle Reg No": "MH01AA0002",
      "CC/GVW": "798/2120",
      "Due Date": new Date(Date.UTC(2026, 3, 9)),
    }),
    row({
      "Customer Name": "Zero Lead",
      "Mobile No": "09820732667",
      "Policy No": "RT-3",
      "Vehicle Reg No": null,
      "Policy Type": "New",
      "Status#2": "Promised",
      "NCB%": 0,
      "Net Premium": 1234.5,
    }),
    row({
      "Customer Name": "Plus Ninety One",
      "Mobile No": "+91 98207 32668",
      "Policy No": "RT-4",
      "Vehicle Reg No": "MH01AA0004",
      "Remarks ": null,
      "End Date": null,
    }),
  ];
  type ParsedLike = { rowNumber: number; policy: Record<string, unknown> };
  const stripRow = ({ rowNumber: _r, ...rest }: ParsedLike) => {
    void _r;
    return rest;
  };
  const sorted = (rows: ParsedLike[]) =>
    [...rows].sort((a, b) => String(a.policy.policyNo).localeCompare(String(b.policy.policyNo)));

  it("export then parse gives the same rows as the original workbook", async () => {
    const original = await parseWorkbook(await makeWorkbook(varied()));
    await importRows(varied());
    const res = await download();
    const again = await parseWorkbook(res.rawPayload);
    expect(again.problems).toEqual([]);
    expect(sorted(again.rows).map(stripRow)).toEqual(sorted(original.rows).map(stripRow));
  });

  it("importing the exported file changes nothing", async () => {
    await importRows(varied());
    const before = {
      clients: await prisma.client.count(),
      vehicles: await prisma.vehicle.count(),
      policies: await prisma.policy.count(),
    };
    const { payload, headers } = multipartBody((await download()).rawPayload);
    const report = (
      await app.inject({ method: "POST", url: "/api/import/commit", payload, headers, cookies })
    ).json();
    expect(report.created).toEqual({ clients: 0, vehicles: 0, policies: 0 });
    expect(report.updated).toEqual({ policies: 0 });
    expect(report.unchanged).toBeGreaterThanOrEqual(3); // the row without a policy number is created again
    expect(await prisma.client.count()).toBe(before.clients);
    expect(await prisma.vehicle.count()).toBe(before.vehicles);
  });
});
