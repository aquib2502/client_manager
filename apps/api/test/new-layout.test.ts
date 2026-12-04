import ExcelJS from "exceljs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { parseWorkbook } from "../src/import/parse";
import { authedApp, wipeBusinessData } from "./helpers";
import { multipartBody } from "./workbook";

/** The owner's current sheet: exact header text, including stray spaces, dots and the 4 blank columns. */
const NEW_HEADERS = [
  "SR NO ", "Customer Name", "Customer Mobile No.", "Customer Email ID", "Product", " Policy No",
  "Insurer Name", "Plan Type", "Registration No.", "Registration Date", "Make", "Model", "Variant Name",
  "REF NAME", "ref Mobile No", "Policy Tenure", "NCB", "Policy start date ", "Policy end  date .",
  "Due Month", "Net Premium", "GST AMT", "TP AMT ", "Sum Assured", null, null, null, null,
  "Intermediary Name",
];

const SAMPLE: Record<string, unknown> = {
  "SR NO ": 1,
  "Customer Name": "TEST CUSTOMER",
  "Customer Mobile No.": 9000012345,
  "Customer Email ID": "a@example.com",
  Product: "Two Wheeler",
  " Policy No": "D000000001",
  "Insurer Name": "Go Digit General Insurance Ltd",
  "Plan Type": "Stand-alone TP",
  "Registration No.": "MH01ZZ0001",
  "Registration Date": new Date(Date.UTC(2024, 9, 11)),
  Make: "SUZUKI ",
  Model: "SAMPLE MODEL/",
  "Variant Name": "PETROL ",
  "REF NAME": "DIRECT ",
  "ref Mobile No": "DIRECT ",
  "Policy Tenure": 1,
  NCB: 0,
  "Policy start date ": new Date(Date.UTC(2026, 11, 4)),
  "Policy end  date .": new Date(Date.UTC(2027, 11, 3)),
  "Due Month": "december ",
  "Net Premium": 664,
  "GST AMT": 119,
  "TP AMT ": 668,
  "Sum Assured": 783,
  "Intermediary Name": "PROBUS INSURANCE",
};

async function sheet(rows: Record<string, unknown>[], headers: (string | null)[] = NEW_HEADERS, before = 0) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  for (let i = 0; i < before; i++) ws.addRow(["My renewal register"]);
  ws.addRow(headers);
  for (const r of rows) ws.addRow(headers.map((h) => (h === null ? null : (r[h] ?? null))));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const parse = async (rows: Record<string, unknown>[]) => parseWorkbook(await sheet(rows));

describe("reading the new sheet", () => {
  it("maps every heading, taking dates from policy start/end and Sum Assured as net + GST", async () => {
    const { rows, problems, ignoredColumns } = await parse([SAMPLE]);
    expect(problems).toEqual([]);
    expect(ignoredColumns).toEqual([]);
    const r = rows[0]!;
    expect(r.warnings).toEqual([]);
    expect(r.client).toEqual({ name: "TEST CUSTOMER", mobile: "9000012345", email: "a@example.com" });
    expect(r.vehicle).toMatchObject({
      regNo: "MH01ZZ0001", regDate: "2024-10-11", regYear: 2024,
      make: "SUZUKI", model: "SAMPLE MODEL/", variant: "PETROL",
      makeModel: "SUZUKI SAMPLE MODEL/ PETROL",
    });
    expect(r.policy).toMatchObject({
      product: "Two Wheeler", policyNo: "D000000001", insurer: "Go Digit General Insurance Ltd",
      subProduct: "Stand-alone TP", refName: "DIRECT", refMobile: "DIRECT", policyTerm: 1, ncbPercent: 0,
      startDate: "2026-12-04", endDate: "2027-12-03", dueDate: "2027-12-03",
      netPremium: 664, gstAmt: 119, tpPremium: 668, sumAssured: 783, grossPremium: 783,
      intermediaryName: "PROBUS INSURANCE",
    });
  });

  it("uses net + GST and warns when the sheet's Sum Assured differs", async () => {
    const { rows } = await parse([{ ...SAMPLE, "Net Premium": 19321, "GST AMT": 3477, "Sum Assured": 11111 }]);
    expect(rows[0]!.policy).toMatchObject({ sumAssured: 22798, grossPremium: 22798 });
    expect(rows[0]!.warnings.join(" ")).toMatch(/11111.*22798/);
  });

  it("silently ignores rows that only have a serial number", async () => {
    const { rows, problems, totalRows } = await parse([SAMPLE, { "SR NO ": 2 }, { "SR NO ": 3 }]);
    expect(rows).toHaveLength(1);
    expect(problems).toEqual([]);
    expect(totalRows).toBe(1);
  });
});

describe("forgiving headings", () => {
  it("ignores case, spaces, dots and underscores", async () => {
    const headers = ["CUSTOMER   NAME", "customer_mobile_no", "policy-NO.", "POLICY END DATE"];
    const buf = await sheet(
      [{ "CUSTOMER   NAME": "Asha", customer_mobile_no: 9820732667, "policy-NO.": "P1", "POLICY END DATE": "31/12/2027" }],
      headers,
    );
    const { rows, problems } = await parseWorkbook(buf);
    expect(problems).toEqual([]);
    expect(rows[0]!.client).toEqual({ name: "Asha", mobile: "9820732667" });
    expect(rows[0]!.policy).toMatchObject({ policyNo: "P1", dueDate: "2027-12-31" });
  });

  it("accepts small spelling mistakes and says how it read them", async () => {
    const headers = ["Custmer Name", "Insurer Nme", "Registraton No", "Policy end dat", "Intermidiary Name"];
    const buf = await sheet(
      [{ "Custmer Name": "Asha", "Insurer Nme": "TATA", "Registraton No": "MH01AA0001", "Policy end dat": "2027-01-01", "Intermidiary Name": "PROBUS" }],
      headers,
    );
    const parsed = await parseWorkbook(buf);
    expect(parsed.problems).toEqual([]);
    expect(parsed.rows[0]!.policy).toMatchObject({ insurer: "TATA", intermediaryName: "PROBUS", dueDate: "2027-01-01" });
    expect(parsed.rows[0]!.vehicle.regNo).toBe("MH01AA0001");
    expect(parsed.columnNotes.join(" ")).toMatch(/Custmer Name.*Customer Name/);
  });

  it("does not mistake a different column for a similar one", async () => {
    const headers = ["Customer Name", "Policy end date", "OD Premium", "TP AMT", "Favourite Colour"];
    const buf = await sheet(
      [{ "Customer Name": "A", "Policy end date": "2027-01-01", "OD Premium": 5, "TP AMT": 7, "Favourite Colour": "red" }],
      headers,
    );
    const { rows, ignoredColumns } = await parseWorkbook(buf);
    expect(rows[0]!.policy).toMatchObject({ odPremium: 5, tpPremium: 7 });
    expect(ignoredColumns).toEqual(["Favourite Colour"]);
  });

  it("finds the heading row even when there is a title above it", async () => {
    const { rows } = await parseWorkbook(await sheet([SAMPLE], NEW_HEADERS, 2));
    expect(rows[0]!.rowNumber).toBe(4);
    expect(rows[0]!.client.name).toBe("TEST CUSTOMER");
  });
});

describe("small mistakes do not stop a row", () => {
  it("leaves out a bad value with a warning and imports the rest", async () => {
    const { rows, problems } = await parse([
      {
        ...SAMPLE,
        "Customer Mobile No.": 900001234,
        "Customer Email ID": "nope",
        NCB: "abc",
        "TP AMT ": "??",
        "Policy Tenure": 500,
        "Registration Date": "sometime",
      },
    ]);
    expect(problems).toEqual([]);
    const r = rows[0]!;
    expect(r.client.mobile).toBeUndefined();
    expect(r.client.email).toBeUndefined();
    expect(r.policy.ncbPercent).toBeUndefined();
    expect(r.policy.tpPremium).toBeUndefined();
    expect(r.policy.policyTerm).toBeUndefined();
    expect(r.vehicle.regDate).toBeUndefined();
    expect(r.warnings.length).toBeGreaterThanOrEqual(6);
    expect(r.policy.insurer).toBe("Go Digit General Insurance Ltd");
  });

  it("works out a missing end date from the start date, and only skips a row with no name or no dates", async () => {
    const { rows, problems } = await parse([
      { ...SAMPLE, "Policy end  date .": null },
      { ...SAMPLE, " Policy No": "X2", "Customer Name": null },
      { ...SAMPLE, " Policy No": "X3", "Policy end  date .": null, "Policy start date ": null },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.policy.endDate).toBe("2027-12-03");
    expect(rows[0]!.warnings.join(" ")).toMatch(/end date/i);
    expect(problems.map((p) => p.message).join(" ")).toMatch(/name.*date/i);
  });

  it("accepts a 10 digit mobile written with +91 or a leading 0", async () => {
    for (const written of ["+91 90000 12345", "09000012345", "919000012345"]) {
      const { rows } = await parse([{ ...SAMPLE, "Customer Mobile No.": written }]);
      expect(rows[0]!.client.mobile, written).toBe("9000012345");
    }
  });
});

describe("import then export in the new format", () => {
  let app: Awaited<ReturnType<typeof authedApp>>["app"];
  let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];
  beforeAll(async () => {
    ({ app, cookies } = await authedApp());
  });
  beforeEach(() => wipeBusinessData());
  afterAll(() => prisma.$disconnect());

  const commit = async (file: Buffer) => {
    const { payload, headers } = multipartBody(file);
    const res = await app.inject({ method: "POST", url: "/api/import/commit", payload, headers, cookies });
    expect(res.statusCode).toBe(200);
    return res.json();
  };
  const download = async () =>
    (await app.inject({ method: "GET", url: "/api/export/policies.xlsx", cookies })).rawPayload;

  it("writes the owner's headings in order, blank columns included, with the values back", async () => {
    await commit(await sheet([SAMPLE]));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await download()) as unknown as ArrayBuffer);
    const ws = wb.worksheets[0]!;
    NEW_HEADERS.forEach((h, i) => expect(ws.getRow(1).getCell(i + 1).value ?? null, `col ${i + 1}`).toBe(h));
    const value = (h: string) => {
      const v = ws.getRow(2).getCell(NEW_HEADERS.indexOf(h) + 1).value;
      return v instanceof Date ? v.toISOString().slice(0, 10) : v;
    };
    expect(value("Customer Mobile No.")).toBe(9000012345);
    expect(value("Make")).toBe("SUZUKI");
    expect(value("Model")).toBe("SAMPLE MODEL/");
    expect(value("Registration Date")).toBe("2024-10-11");
    expect(value("Policy end  date .")).toBe("2027-12-03");
    expect(value("Due Month")).toBe("DECEMBER");
    expect(value("Sum Assured")).toBe(783);
    expect(value("Intermediary Name")).toBe("PROBUS INSURANCE");
    expect(value("ref Mobile No")).toBe("DIRECT");
  });

  it("re-importing the export changes nothing", async () => {
    await commit(await sheet([SAMPLE]));
    const report = await commit(await download());
    expect(report.created).toEqual({ clients: 0, vehicles: 0, policies: 0 });
    expect(report.updated).toEqual({ policies: 0 });
    expect(report.unchanged).toBe(1);
  });

  it("shows an old record that only had a make/model text under Model", async () => {
    const client = await prisma.client.create({ data: { name: "Old" } });
    const vehicle = await prisma.vehicle.create({ data: { makeModel: "HYUNDAI CRETA" } });
    await prisma.policy.create({ data: { clientId: client.id, vehicleId: vehicle.id, dueDate: new Date("2027-01-01") } });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await download()) as unknown as ArrayBuffer);
    const row = wb.worksheets[0]!.getRow(2);
    expect(row.getCell(NEW_HEADERS.indexOf("Model") + 1).value).toBe("HYUNDAI CRETA");
    expect(row.getCell(NEW_HEADERS.indexOf("Policy end  date .") + 1).value).toBeInstanceOf(Date);
  });

  it("keeps an older policy's Sum Assured when the new format is imported over it", async () => {
    const client = await prisma.client.create({ data: { name: "TEST CUSTOMER", mobile: "9000012345" } });
    await prisma.policy.create({
      data: { clientId: client.id, policyNo: "D000000001", dueDate: new Date("2027-12-03"), grossPremium: 783, sumAssured: 500000 },
    });
    await commit(await sheet([SAMPLE]));
    expect(Number((await prisma.policy.findUniqueOrThrow({ where: { policyNo: "D000000001" } })).sumAssured)).toBe(500000);
  });
});
