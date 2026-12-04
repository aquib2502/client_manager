import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseRenewalStatus } from "../src/import/columns";
import { ImportError, parseWorkbook } from "../src/import/parse";
import { HEADERS, makeWorkbook, row } from "./workbook";

const parse = async (rows: unknown[][], headers?: string[]) =>
  parseWorkbook(await makeWorkbook(rows, headers));

describe("a valid row", () => {
  it("maps every column to its field", async () => {
    const { rows, problems, totalRows } = await parse([row()]);
    expect(problems).toEqual([]);
    expect(totalRows).toBe(1);
    const r = rows[0]!;
    expect(r.rowNumber).toBe(2);
    expect(r.client).toEqual({
      name: "SALMAN UMAR PATEL",
      mobile: "9920732667",
      email: "SALIM.DELUXE@GMAIL.COM",
    });
    expect(r.vehicle).toMatchObject({
      regNo: "MH04KD6738",
      regYear: 2020,
      makeModel: "HYUNDAI CRETA CRDI 1.6 SX",
      engineNo: "D4FBKM809527",
      chassisNo: "MALC381ULKM598332",
      ccGvw: "1582",
      fuel: "DIESEL",
      seating: 5,
    });
    expect(r.policy).toMatchObject({
      policyType: "Rollover",
      lob: "Motor",
      associateCode: "BWA0214",
      associateName: "Misbah Inayatbhai Lohia",
      rmSaName: "Asif Menon",
      bmName: "Abutalha",
      proposalNo: "6203951701",
      policyNo: "6203951701",
      paymentMode: "Online",
      premiumPaymentMode: "Annual",
      product: "PRIVATE CAR COMPREHENSIVE",
      subProduct: "Comprehensive",
      insurer: "TATA AIG General Insurance Company Limited",
      premiumPaymentTerm: 0,
      policyTerm: 0,
      loginDate: "2024-12-19",
      issuanceDate: "2024-12-19",
      startDate: "2025-01-03",
      endDate: "2026-01-02",
      dueDate: "2026-01-02",
      netPremium: 17763,
      gstAmt: 3198,
      grossPremium: 20961,
      sumAssured: 800000,
      odPremium: 9691,
      tpPremium: 8072,
      issueStatus: "Issued",
      policyCopyStatus: "Received",
      ncbPercent: 45,
      commissionBasedOn: "OD",
      creditedPremium: 9691,
      renewalStatus: "follow_up",
      notes: "call after 10am",
    });
  });

  it("reads the two Status columns by position and ignores Sr. No and Due Month", async () => {
    const { rows } = await parse([row({ Status: "Issued", "Status#2": "Promised" })]);
    expect(rows[0]!.policy).toMatchObject({ issueStatus: "Issued", renewalStatus: "promised" });
  });
});

describe("cell cleaning", () => {
  it("cleans phone numbers however they are stored", async () => {
    const cases: [unknown, string | undefined][] = [
      [9920732667, "9920732667"],
      ["98207 32667", "9820732667"],
      ["+91 98207-32667", "9820732667"],
      ["9820732667.0", "9820732667"],
      ["09820732667", "9820732667"],
      [null, undefined],
    ];
    for (const [input, expected] of cases) {
      const { rows } = await parse([row({ "Mobile No": input })]);
      expect(rows[0]!.client.mobile, String(input)).toBe(expected);
    }
  });

  it("drops an unusable phone number with a warning instead of skipping the row", async () => {
    const { rows, problems } = await parse([row({ "Mobile No": "call office" })]);
    expect(problems).toEqual([]);
    expect(rows[0]!.client.mobile).toBeUndefined();
    expect(rows[0]!.warnings.join(" ")).toMatch(/mobile/i);
  });

  it("accepts money as numbers and as text with commas", async () => {
    const { rows } = await parse([row({ "Net Premium": "1,23,456.50", "Gross Premium": 99.5 })]);
    expect(rows[0]!.policy).toMatchObject({ netPremium: 123456.5, grossPremium: 99.5 });
  });

  it("keeps CC/GVW as text, including values like 798/2120", async () => {
    const a = await parse([row({ "CC/GVW": "798/2120" })]);
    expect(a.rows[0]!.vehicle.ccGvw).toBe("798/2120");
    const b = await parse([row({ "CC/GVW": 986 })]);
    expect(b.rows[0]!.vehicle.ccGvw).toBe("986");
  });

  it("reads dates from date cells, ISO text, day-first text and Excel serial numbers", async () => {
    const { rows } = await parse([
      row({
        "Due Date": "2026-03-10",
        "End Date": "10/03/2026",
        "Start Date": "11-03-2025",
        "Login Date": 46091, // Excel serial for 2026-03-10
      }),
    ]);
    expect(rows[0]!.policy).toMatchObject({
      dueDate: "2026-03-10",
      endDate: "2026-03-10",
      startDate: "2025-03-11",
      loginDate: "2026-03-10",
    });
  });

  it("maps renewal status words", () => {
    expect(parseRenewalStatus("follow up")).toBe("follow_up");
    expect(parseRenewalStatus("Follow Up")).toBe("follow_up");
    expect(parseRenewalStatus("  FOLLOWUP ")).toBe("follow_up");
    expect(parseRenewalStatus("promised")).toBe("promised");
    expect(parseRenewalStatus("Renewed")).toBe("renewed");
    expect(parseRenewalStatus("LOST")).toBe("lost");
    expect(parseRenewalStatus("whatever")).toBe("other");
    expect(parseRenewalStatus(undefined)).toBe("follow_up");
    expect(parseRenewalStatus("")).toBe("follow_up");
  });

  it("treats formulas, rich text and hyperlinks by their visible value", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sheet1");
    ws.addRow(HEADERS);
    const r = row();
    const nameCol = HEADERS.indexOf("Customer Name") + 1;
    const emailCol = HEADERS.indexOf("Email ID") + 1;
    const netCol = HEADERS.indexOf("Net Premium") + 1;
    ws.addRow(r);
    ws.getCell(2, nameCol).value = { richText: [{ text: "Asha " }, { text: "Kumar" }] };
    ws.getCell(2, emailCol).value = {
      text: "asha@example.com",
      hyperlink: "mailto:asha@example.com",
    };
    ws.getCell(2, netCol).value = { formula: "10000+5000", result: 15000 };
    const { rows, problems } = await parseWorkbook(Buffer.from(await wb.xlsx.writeBuffer()));
    expect(problems).toEqual([]);
    expect(rows[0]!.client).toMatchObject({ name: "Asha Kumar", email: "asha@example.com" });
    expect(rows[0]!.policy).toMatchObject({ netPremium: 15000 });
  });
});

describe("bad and unusual rows", () => {
  it("ignores completely blank rows", async () => {
    const blank = HEADERS.map(() => null);
    const { rows, problems, totalRows } = await parse([row(), blank, row({ "Policy No": "P-2" })]);
    expect(rows).toHaveLength(2);
    expect(problems).toEqual([]);
    expect(totalRows).toBe(2);
  });

  it("skips a row with no customer name, naming the row and reason", async () => {
    const { rows, problems } = await parse([
      row(),
      row({ "Customer Name": "", "Policy No": "P-2" }),
    ]);
    expect(rows).toHaveLength(1);
    expect(problems).toEqual([{ rowNumber: 3, message: expect.stringMatching(/customer name/i) }]);
  });

  it("uses the end date when the due date is missing, then the start date, and skips only with no date at all", async () => {
    const a = await parse([row({ "Due Date": null })]);
    expect(a.rows[0]!.policy.dueDate).toBe("2026-01-02");
    const b = await parse([row({ "Due Date": null, "End Date": null })]);
    expect(b.rows[0]!.policy.dueDate).toBe("2026-01-02"); // one year from 2025-01-03
    const c = await parse([row({ "Due Date": null, "End Date": null, "Start Date": null })]);
    expect(c.rows).toHaveLength(0);
    expect(c.problems[0]!.message).toMatch(/date/i);
  });

  it("leaves out an impossible date, text in a money cell, an unknown type or NCB over 100, with a warning", async () => {
    const { rows, problems } = await parse([
      row({ "Due Date": "2026-02-30" }),
      row({ "Net Premium": "abc", "Policy No": "BAD-MONEY" }),
      row({ "Policy Type": "Weird", "Policy No": "BAD-TYPE" }),
      row({ "NCB%": 150, "Policy No": "BAD-NCB" }),
    ]);
    expect(problems).toEqual([]);
    expect(rows).toHaveLength(4);
    expect(rows[0]!.policy.dueDate).toBe("2026-01-02"); // falls back to the end date
    expect(rows[1]!.policy.netPremium).toBeUndefined();
    expect(rows[2]!.policy.policyType).toBeUndefined();
    expect(rows[3]!.policy.ncbPercent).toBeUndefined();
    const text = rows.map((r) => r.warnings.join(" "));
    expect(text[0]).toMatch(/due date/i);
    expect(text[1]).toMatch(/net premium/i);
    expect(text[2]).toMatch(/policy type/i);
    expect(text[3]).toMatch(/ncb/i);
  });

  it("leaves out a money value too large for the database, with a warning", async () => {
    const { rows, problems } = await parse([row({ "Sum Assured": 6203951701 * 10 })]);
    expect(problems).toEqual([]);
    expect(rows[0]!.policy.sumAssured).toBeUndefined();
    expect(rows[0]!.warnings.join(" ")).toMatch(/sum assured/i);
  });

  it("warns about a missing policy number and keeps the row", async () => {
    const { rows } = await parse([row({ "Policy No": null })]);
    expect(rows[0]!.policy.policyNo).toBeUndefined();
    expect(rows[0]!.warnings.join(" ")).toMatch(/policy number/i);
  });

  it("drops a malformed email with a warning", async () => {
    const { rows } = await parse([row({ "Email ID": "not-an-email" })]);
    expect(rows[0]!.client.email).toBeUndefined();
    expect(rows[0]!.warnings.join(" ")).toMatch(/email/i);
  });

  it("handles emoji, long text and formula-looking text as plain text", async () => {
    const { rows } = await parse([
      row({ "Customer Name": "Ravi \u{1F697}", "Remarks ": `=1+1 ${"x".repeat(2000)}` }),
    ]);
    expect(rows[0]!.client.name).toBe("Ravi \u{1F697}");
    expect(String(rows[0]!.policy.notes).startsWith("=1+1 xxx")).toBe(true);
  });

  it("lists unknown headers as ignored columns", async () => {
    const headers = [...HEADERS, "Favourite Colour"];
    const { ignoredColumns, problems } = await parse([[...row(), "blue"]], headers);
    expect(ignoredColumns).toEqual(["Favourite Colour"]);
    expect(problems).toEqual([]);
  });

  it("matches headers regardless of case and spacing", async () => {
    const headers = HEADERS.map((h) => `  ${h.toUpperCase()}  `);
    const { rows, problems } = await parse([row()], headers);
    expect(problems).toEqual([]);
    expect(rows[0]!.client.name).toBe("SALMAN UMAR PATEL");
  });
});

describe("file-level problems", () => {
  const fails = async (buffer: Buffer, pattern: RegExp) => {
    const err = await parseWorkbook(buffer).catch((e) => e);
    expect(err).toBeInstanceOf(ImportError);
    expect((err as Error).message).toMatch(pattern);
  };

  it("rejects bytes that are not an xlsx", async () => {
    await fails(Buffer.from("hello, this is a csv\n1,2,3"), /not an excel/i);
    await fails(Buffer.alloc(0), /not an excel|empty/i);
  });

  it("rejects a corrupt zip", async () => {
    const good = await makeWorkbook([row()]);
    await fails(good.subarray(0, Math.floor(good.length / 2)), /could not be read/i);
    const damaged = Buffer.from(good);
    damaged.fill(0x41, 40, 200);
    await fails(damaged, /could not be read|not an excel/i);
  });

  it("rejects a sheet with none of the expected headers", async () => {
    await fails(await makeWorkbook([["a", "b"]], ["Foo", "Bar"]), /expected columns/i);
  });

  it("accepts a workbook with the right headers and no data rows", async () => {
    const r = await parse([]);
    expect(r.rows).toEqual([]);
    expect(r.totalRows).toBe(0);
  });

  it("rejects more than 20,000 data rows", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sheet1");
    ws.addRow(HEADERS);
    const r = row();
    for (let i = 0; i < 20001; i++) ws.addRow(r);
    await fails(Buffer.from(await wb.xlsx.writeBuffer()), /20,000/);
  }, 120000);
});
