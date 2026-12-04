import ExcelJS from "exceljs";
import type { PrismaClient } from "@prisma/client";
import { EXPORT_COLUMNS } from "../import/columns";

const MONTHS = [
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];

const num = (d: { toNumber(): number } | null) => (d === null ? null : d.toNumber());

function mobileCell(value: string | null) {
  return value && /^[1-9][0-9]{9}$/.test(value) ? Number(value) : value;
}

/**
 * Make / Model / Variant are shown separately while they still agree with the make/model text used in
 * the app. Older records (and ones edited in the app) only have that text: it goes under Model.
 */
function vehicleNames(
  v: { make: string | null; model: string | null; variant: string | null; makeModel: string | null } | null,
) {
  if (!v) return { make: null, model: null, variant: null };
  const joined = [v.make, v.model, v.variant].filter(Boolean).join(" ");
  if (joined && (!v.makeModel || v.makeModel === joined)) {
    return { make: v.make, model: v.model, variant: v.variant };
  }
  return { make: null, model: v.makeModel, variant: null };
}

export async function buildPoliciesWorkbook(db: PrismaClient): Promise<Buffer> {
  const policies = await db.policy.findMany({
    where: { deletedAt: null, client: { deletedAt: null } },
    include: { client: true, vehicle: true },
    orderBy: [
      { dueDate: { sort: "asc", nulls: "last" } },
      { client: { name: "asc" } },
      { id: "asc" },
    ],
  });

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1");
  const header = sheet.addRow(EXPORT_COLUMNS.map((c) => c.header));
  header.font = { bold: true };

  policies.forEach((p, index) => {
    const v = p.vehicle;
    const end = p.endDate ?? p.dueDate;
    const net = num(p.netPremium);
    const gst = num(p.gstAmt);
    const values: Record<string, ExcelJS.CellValue> = {
      srNo: index + 1,
      name: p.client.name,
      mobile: mobileCell(p.client.mobile),
      email: p.client.email,
      product: p.product,
      policyNo: p.policyNo,
      insurer: p.insurer,
      subProduct: p.subProduct,
      regNo: v?.regNo ?? v?.regNote ?? null,
      regDate: v?.regDate ?? v?.regYear ?? null,
      ...vehicleNames(v),
      refName: p.refName,
      refMobile: p.refMobile,
      policyTerm: p.policyTerm,
      ncbPercent: p.ncbPercent,
      startDate: p.startDate,
      endDate: end,
      dueMonth: end ? MONTHS[end.getUTCMonth()]! : null,
      netPremium: net,
      gstAmt: gst,
      tpPremium: num(p.tpPremium),
      // Sum Assured on this sheet is Net Premium + GST.
      sumAssured:
        net !== null && gst !== null
          ? (Math.round(net * 100) + Math.round(gst * 100)) / 100
          : num(p.sumAssured),
      intermediaryName: p.intermediaryName,
    };
    const row = sheet.addRow(EXPORT_COLUMNS.map((c) => (c.field ? (values[c.field] ?? null) : null)));
    EXPORT_COLUMNS.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      if (c.format && cell.value !== null && !(c.field === "regDate" && typeof cell.value === "number")) {
        cell.numFmt = c.format;
      }
    });
  });

  EXPORT_COLUMNS.forEach((c, i) => {
    sheet.getColumn(i + 1).width = c.header ? Math.max(12, Math.min(c.header.length + 4, 28)) : 4;
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
