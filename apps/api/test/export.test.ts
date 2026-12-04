import ExcelJS from "exceljs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";
import { makeWorkbook, multipartBody, row } from "./workbook";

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
const HEADERS = [
  "SR NO ", "Customer Name", "Customer Mobile No.", "Customer Email ID", "Product", " Policy No",
  "Insurer Name", "Plan Type", "Registration No.", "Registration Date", "Make", "Model", "Variant Name",
  "REF NAME", "ref Mobile No", "Policy Tenure", "NCB", "Policy start date ", "Policy end  date .",
  "Due Month", "Net Premium", "GST AMT", "TP AMT ", "Sum Assured", null, null, null, null,
  "Intermediary Name",
];
const col = (h: string) => HEADERS.indexOf(h) + 1;
const at = (ws: ExcelJS.Worksheet, n: number, h: string) => ws.getRow(n).getCell(col(h)).value;
const person = (i: number, over: Record<string, unknown> = {}) =>
  row({ "Policy No": `P-${i}`, "Customer Name": `Person ${i}`, "Mobile No": 9000000000 + i, "Vehicle Reg No": `MH01AA000${i}`, ...over });

describe("export", () => {
  it("answers with a downloadable xlsx", async () => {
    const res = await download();
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="policies-2026-11-25.xlsx"');
  });

  it("gives only the headings for an empty database", async () => {
    expect((await exported()).rowCount).toBe(1);
  });

  it("numbers rows in end-date order", async () => {
    await importRows([
      person(3, { "End Date": new Date(Date.UTC(2027, 2, 1)), "Due Date": null }),
      person(1, { "End Date": new Date(Date.UTC(2027, 0, 1)), "Due Date": null }),
    ]);
    const ws = await exported();
    expect([2, 3].map((n) => at(ws, n, " Policy No"))).toEqual(["P-1", "P-3"]);
    expect([2, 3].map((n) => at(ws, n, "SR NO "))).toEqual([1, 2]);
    expect([2, 3].map((n) => at(ws, n, "Due Month"))).toEqual(["JANUARY", "MARCH"]);
  });

  it("leaves out deleted policies and policies of deleted clients", async () => {
    await importRows([person(1), person(2), person(3)]);
    await prisma.policy.update({ where: { policyNo: "P-2" }, data: { deletedAt: new Date() } });
    await prisma.client.updateMany({ where: { name: "Person 3" }, data: { deletedAt: new Date() } });
    const ws = await exported();
    expect(ws.rowCount).toBe(2);
    expect(at(ws, 2, " Policy No")).toBe("P-1");
  });

  it("keeps emoji and formula-looking text as plain text", async () => {
    await importRows([person(1, { "Customer Name": "Ravi \u{1F697}", "Insurance Company": "=1+1" })]);
    const ws = await exported();
    expect(at(ws, 2, "Customer Name")).toBe("Ravi \u{1F697}");
    expect(at(ws, 2, "Insurer Name")).toBe("=1+1");
  });

  it("writes a 'NEW ...' placeholder registration exactly, keeping two such cars apart", async () => {
    await importRows([
      person(1, { "Vehicle Reg No": "NEW MUMBAI MH 47" }),
      person(2, { "Vehicle Reg No": "NEW MUMBAI MH 47" }),
    ]);
    expect(await prisma.vehicle.count()).toBe(2);
    const ws = await exported();
    expect([2, 3].map((n) => at(ws, n, "Registration No."))).toEqual(["NEW MUMBAI MH 47", "NEW MUMBAI MH 47"]);
  });

  it("requires a session", async () => {
    expect((await app.inject({ method: "GET", url: "/api/export/policies.xlsx" })).statusCode).toBe(401);
  });
});
