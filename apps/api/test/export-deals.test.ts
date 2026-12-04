import ExcelJS from "exceljs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => new Date("2026-11-25T10:00:00Z") }));
});
beforeEach(() => wipeBusinessData());
afterAll(() => prisma.$disconnect());

const post = async (url: string, payload: object) => {
  const res = await app.inject({ method: "POST", url, payload, cookies });
  expect(res.statusCode).toBe(201);
  return res.json();
};
const download = async () => {
  const res = await app.inject({ method: "GET", url: "/api/export/deals.xlsx", cookies });
  expect(res.statusCode).toBe(200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(res.rawPayload as unknown as ArrayBuffer);
  return { res, deals: wb.getWorksheet("Deals")!, expenses: wb.getWorksheet("Expenses")! };
};
/** One data row as { heading: value }. */
const record = (ws: ExcelJS.Worksheet, n: number) => {
  const out: Record<string, ExcelJS.CellValue> = {};
  ws.getRow(1).eachCell((cell, i) => {
    out[String(cell.value)] = ws.getRow(n).getCell(i).value;
  });
  return out;
};
const headings = (ws: ExcelJS.Worksheet) => (ws.getRow(1).values as unknown[]).slice(1);

describe("deals export", () => {
  it("gives only the headings on both sheets for an empty database", async () => {
    const { res, deals, expenses } = await download();
    expect(res.headers["content-disposition"]).toBe('attachment; filename="deals-2026-11-25.xlsx"');
    expect(headings(deals)).toEqual([
      "Vehicle Reg No", "Make/Model", "Year", "Fuel", "Type", "Status", "Bought From",
      "Bought From Mobile", "Buy Date", "Buy Price", "Expenses Total", "Sold To",
      "Sold To Mobile", "Sell Date", "Sell Price", "Profit", "Notes",
    ]);
    expect(headings(expenses)).toEqual(["Vehicle", "Date", "Category", "Amount", "Note"]);
    expect([deals.rowCount, expenses.rowCount]).toEqual([1, 1]);
  });

  it("writes one deal row with the same profit as the app, and a row per expense", async () => {
    const buyer = await post("/api/clients", { name: "Linked Buyer", mobile: "9000000002" });
    const deal = await post("/api/deals", {
      vehicle: { regNo: "MH01ZZ0001", makeModel: "Sample Car", kind: "Car" },
      status: "sold",
      sellerName: "Walk In",
      sellerMobile: "9000000001",
      buyDate: "2026-11-01",
      buyPrice: 100000.1,
      buyerClientId: buyer.id,
      sellDate: "2026-11-20",
      sellPrice: 150000.4,
    });
    await post(`/api/deals/${deal.id}/expenses`, { amount: 1000.1, date: "2026-11-02", category: "Repair" });
    await post(`/api/deals/${deal.id}/expenses`, { amount: 2000.2, date: "2026-11-03", note: "Paint job" });

    const { deals, expenses } = await download();
    expect(deals.rowCount).toBe(2);
    const row = record(deals, 2);
    expect(row).toMatchObject({
      "Vehicle Reg No": "MH01ZZ0001",
      "Make/Model": "Sample Car",
      Type: "Car",
      Status: "Sold",
      "Bought From": "Walk In",
      "Bought From Mobile": "9000000001",
      "Buy Price": 100000.1,
      "Expenses Total": 3000.3,
      "Sold To": "Linked Buyer",
      "Sold To Mobile": "9000000002",
      "Sell Price": 150000.4,
      Profit: 47000,
    });
    expect(row["Buy Date"]).toEqual(new Date("2026-11-01T00:00:00Z"));
    expect(deals.getRow(2).getCell(9).numFmt).toBe("mm-dd-yy");
    expect(expenses.rowCount).toBe(3);
    expect(record(expenses, 2)).toMatchObject({ Vehicle: "MH01ZZ0001", Category: "Repair", Amount: 1000.1 });
    expect(record(expenses, 3)).toMatchObject({ Amount: 2000.2, Note: "Paint job" });
  });

  it("leaves out deleted deals and their expenses", async () => {
    const deal = await post("/api/deals", { vehicle: { makeModel: "Gone" } });
    await post(`/api/deals/${deal.id}/expenses`, { amount: 5 });
    await app.inject({ method: "DELETE", url: `/api/deals/${deal.id}`, cookies });
    const { deals, expenses } = await download();
    expect([deals.rowCount, expenses.rowCount]).toEqual([1, 1]);
  });

  it("keeps formula-looking text and emoji as text, and blanks what is unknown", async () => {
    await post("/api/deals", { vehicle: { makeModel: "=1+1" }, notes: "good 👍" });
    const row = record((await download()).deals, 2);
    expect(row["Make/Model"]).toBe("=1+1");
    expect(row.Notes).toBe("good 👍");
    expect(row.Status).toBe("In stock");
    expect(row.Profit ?? null).toBeNull();
    expect(row["Buy Price"] ?? null).toBeNull();
  });

  it("requires a session", async () => {
    const res = await app.inject({ method: "GET", url: "/api/export/deals.xlsx" });
    expect(res.statusCode).toBe(401);
  });
});
