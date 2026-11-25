import ExcelJS from "exceljs";
import type { PrismaClient } from "@prisma/client";
import { COLUMNS, renewalStatusLabel, type ColumnDef } from "../import/columns";

const DATE_FORMAT = "mm-dd-yy";
const MONTH_FORMAT = "mmm-yy";

type Source = Record<string, unknown> | null | undefined;

const allDigits = (s: string) => s.length > 0 && [...s].every((ch) => ch >= "0" && ch <= "9");

/** The workbook stores numbers where the owner typed numbers; text stays text. */
function plainNumberOrText(value: string, maxDigits: number): string | number {
  return allDigits(value) && value[0] !== "0" && value.length <= maxDigits ? Number(value) : value;
}

function cellValue(def: ColumnDef, source: Source): ExcelJS.CellValue {
  let raw = source?.[def.target!.split(".")[1]!];
  if (def.header === "Vehicle Reg No") raw = raw ?? source?.regNote;
  if (raw === null || raw === undefined) return null;
  switch (def.kind) {
    case "date":
      return raw as Date;
    case "money":
      return typeof raw === "object" && "toNumber" in (raw as object)
        ? (raw as { toNumber(): number }).toNumber()
        : (raw as number);
    case "int":
      return raw as number;
    case "phone":
      return plainNumberOrText(String(raw), 15);
    case "ccgvw":
      return plainNumberOrText(String(raw), 9);
    case "status":
      return renewalStatusLabel(String(raw));
    default:
      return String(raw);
  }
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
  const header = sheet.addRow(COLUMNS.map((c) => c.header));
  header.font = { bold: true };

  policies.forEach((policy, index) => {
    const sources: Record<string, Source> = {
      policy: policy as unknown as Source,
      client: policy.client as unknown as Source,
      vehicle: policy.vehicle as unknown as Source,
    };
    const values = COLUMNS.map((def): ExcelJS.CellValue => {
      if (def.header === "Sr. No") return index + 1;
      if (def.header === "Due Month") {
        const due = policy.dueDate;
        return due ? new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), 1)) : null;
      }
      if (!def.target) return null;
      return cellValue(def, sources[def.target.split(".")[0]!]);
    });
    const row = sheet.addRow(values);
    COLUMNS.forEach((def, i) => {
      const cell = row.getCell(i + 1);
      if (cell.value === null) return;
      if (def.header === "Due Month") cell.numFmt = MONTH_FORMAT;
      else if (def.kind === "date") cell.numFmt = DATE_FORMAT;
      else if (def.header === "Net Premium") cell.numFmt = "0";
    });
  });

  COLUMNS.forEach((def, i) => {
    sheet.getColumn(i + 1).width = Math.max(11, Math.min(def.header.length + 4, 28));
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
