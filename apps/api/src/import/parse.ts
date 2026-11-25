import ExcelJS from "exceljs";
import { z } from "zod";
import { isValidDay, normalizeMobile, policyInputSchema } from "@cm/shared";
import { COLUMNS, normalizeHeader, parseRenewalStatus, type ColumnDef } from "./columns";

export class ImportError extends Error {}

export interface RowProblem {
  rowNumber: number;
  message: string;
}

export interface ParsedRow {
  rowNumber: number;
  client: { name: string; mobile?: string; email?: string };
  vehicle: Record<string, string | number>;
  policy: Record<string, unknown>;
  warnings: string[];
}

export interface ParsedWorkbook {
  rows: ParsedRow[];
  problems: RowProblem[];
  ignoredColumns: string[];
  /** Non-blank data rows in the file. */
  totalRows: number;
}

export const MAX_DATA_ROWS = 20_000;
const PLACEHOLDER_CLIENT = "00000000-0000-4000-8000-000000000000";

class CellIssue extends Error {}

/** The visible value of a cell: unwraps rich text, formulas (their result) and hyperlinks. */
function visible(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return undefined;
  if (v instanceof Date || typeof v !== "object") return v;
  const o = v as unknown as Record<string, unknown>;
  if ("richText" in o) return (o.richText as { text: string }[]).map((t) => t.text).join("");
  if ("error" in o) throw new CellIssue(`contains an error (${String(o.error)})`);
  if ("formula" in o || "sharedFormula" in o) {
    return o.result === undefined ? undefined : visible(o.result as ExcelJS.CellValue);
  }
  if ("hyperlink" in o)
    return o.text !== undefined ? visible(o.text as ExcelJS.CellValue) : o.hyperlink;
  return String(v);
}

const isBlank = (v: unknown) =>
  v === undefined || v === null || (typeof v === "string" && v.trim() === "");
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const pad2 = (n: string) => n.padStart(2, "0");

function toDay(v: unknown): string {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) throw new CellIssue("is not a valid date");
    return dayOf(v);
  }
  if (typeof v === "number") {
    // Excel serial number (days since 1899-12-30)
    if (v >= 1 && v < 2_958_466) return dayOf(new Date(Math.floor(v - 25569) * 86_400_000));
    throw new CellIssue(`"${v}" is not a valid date`);
  }
  const t = String(v).trim();
  if (isValidDay(t)) return t;
  if (t.length > 10 && t[10] === "T" && isValidDay(t.slice(0, 10))) return t.slice(0, 10);
  const parts = t.split(t.includes("/") ? "/" : "-");
  if (parts.length === 3 && parts[2]!.length === 4) {
    const candidate = `${parts[2]}-${pad2(parts[1]!)}-${pad2(parts[0]!)}`;
    if (isValidDay(candidate)) return candidate;
  }
  throw new CellIssue(`"${t}" is not a valid date`);
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  let t = String(v).trim();
  if (t.endsWith("%")) t = t.slice(0, -1);
  t = t.split(",").join("").split(" ").join("");
  const n = Number(t);
  if (t === "" || !Number.isFinite(n)) throw new CellIssue(`"${String(v).trim()}" is not a number`);
  return n;
}

function toPhone(v: unknown): string | undefined {
  let s = typeof v === "number" ? String(Math.trunc(v)) : String(v).trim();
  if (s.endsWith(".0") && [...s.slice(0, -2)].every((ch) => ch >= "0" && ch <= "9"))
    s = s.slice(0, -2);
  s = normalizeMobile(s);
  const digits = [...s].filter((ch) => ch >= "0" && ch <= "9").length;
  return digits >= 7 && digits <= 15 ? s : undefined;
}

type Converted = string | number | undefined;

function convert(def: ColumnDef, v: unknown, warnings: string[]): Converted {
  if (isBlank(v)) return undefined;
  switch (def.kind) {
    case "date":
      return toDay(v);
    case "money":
      return toNumber(v);
    case "int": {
      const n = toNumber(v);
      if (!Number.isInteger(n)) throw new CellIssue(`"${String(v)}" must be a whole number`);
      return n;
    }
    case "phone": {
      const phone = toPhone(v);
      if (!phone)
        warnings.push(`Mobile "${String(v).trim()}" is not a usable phone number and was left out`);
      return phone;
    }
    case "status":
      return parseRenewalStatus(String(v));
    case "policyType": {
      const t = String(v).trim().toLowerCase();
      if (t === "new") return "New";
      if (t === "rollover") return "Rollover";
      throw new CellIssue(`"${String(v).trim()}" is not New or Rollover`);
    }
    case "ccgvw":
    case "text":
      return typeof v === "number" ? String(v) : String(v).trim();
    default:
      return undefined;
  }
}

const HEADER_OF = new Map<string, string>(
  COLUMNS.filter((c) => c.target).map((c) => [c.target!, c.header.trim()]),
);

export async function parseWorkbook(buffer: Buffer): Promise<ParsedWorkbook> {
  if (buffer.length === 0) throw new ImportError("The file is empty");
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new ImportError("This is not an Excel (.xlsx) file");
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ImportError("This file could not be read. Is it a valid .xlsx workbook?");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new ImportError("The workbook has no sheets");

  // Match header cells to the known columns; a repeated header ("Status") matches in order.
  const columnOf: number[] = COLUMNS.map(() => -1);
  const ignoredColumns: string[] = [];
  sheet.getRow(1).eachCell({ includeEmpty: false }, (cell, col) => {
    const text = String(visible(cell.value) ?? "").trim();
    if (text === "") return;
    const norm = normalizeHeader(text);
    const j = COLUMNS.findIndex((c, i) => columnOf[i] === -1 && normalizeHeader(c.header) === norm);
    if (j >= 0) columnOf[j] = col;
    else ignoredColumns.push(text);
  });
  if (columnOf.every((c) => c === -1)) {
    throw new ImportError(
      "None of the expected columns were found. Row 1 should hold the headers (Customer Name, Policy No, Due Date, ...).",
    );
  }
  if (sheet.rowCount - 1 > MAX_DATA_ROWS) {
    throw new ImportError(`The file has more than 20,000 rows. Split it into smaller files.`);
  }

  const rows: ParsedRow[] = [];
  const problems: RowProblem[] = [];
  let totalRows = 0;

  for (let r = 2; r <= sheet.rowCount; r++) {
    const excelRow = sheet.getRow(r);
    const issues: string[] = [];
    const warnings: string[] = [];
    const client: Record<string, string | undefined> = {};
    const vehicle: Record<string, string | number | undefined> = {};
    const policy: Record<string, string | number | undefined> = {};
    let anyValue = false;

    COLUMNS.forEach((def, j) => {
      if (columnOf[j] === -1) return;
      let value: unknown;
      try {
        value = visible(excelRow.getCell(columnOf[j]!).value);
        if (!isBlank(value)) anyValue = true;
        if (!def.target) return;
        const converted = convert(def, value, warnings);
        const [bucket, field] = def.target.split(".") as [string, string];
        (bucket === "client" ? client : bucket === "vehicle" ? vehicle : policy)[field] =
          converted as never;
      } catch (e) {
        if (e instanceof CellIssue) issues.push(`${def.header.trim()}: ${e.message}`);
        else throw e;
      }
    });

    if (!anyValue) continue; // blank row
    totalRows++;

    // "NEW MUMBAI MH 47" means "not registered yet": keep the text, never use it to match vehicles.
    let regNote: string | undefined;
    if (
      typeof vehicle.regNo === "string" &&
      vehicle.regNo.trim().toLowerCase().startsWith("new ")
    ) {
      regNote = vehicle.regNo.trim();
      vehicle.regNo = undefined;
    }

    const name = client.name?.trim();
    if (!name) issues.push("Customer Name is missing");
    else if (name.length > 200) issues.push("Customer Name is too long (max 200 characters)");
    if (client.email && !z.email().safeParse(client.email).success) {
      warnings.push(`Email "${client.email}" is not valid and was left out`);
      client.email = undefined;
    }
    const dueDate = policy.dueDate ?? policy.endDate;
    if (!dueDate) issues.push("Due Date is missing (and there is no End Date to use instead)");

    let parsedPolicy: Record<string, unknown> = {};
    let parsedVehicle: Record<string, string | number> = {};
    if (issues.length === 0) {
      const check = policyInputSchema.safeParse({
        clientId: PLACEHOLDER_CLIENT,
        ...policy,
        dueDate,
        vehicle,
      });
      if (!check.success) {
        for (const issue of check.error.issues) {
          const head = String(issue.path[0]);
          const key = head === "vehicle" ? `vehicle.${String(issue.path[1])}` : `policy.${head}`;
          issues.push(`${HEADER_OF.get(key) ?? head}: ${issue.message}`);
        }
      } else {
        const { clientId: _client, vehicle: v, ...rest } = check.data;
        void _client;
        parsedPolicy = Object.fromEntries(Object.entries(rest).filter(([, x]) => x !== undefined));
        parsedVehicle = Object.fromEntries(
          Object.entries(v ?? {}).filter(([, x]) => x !== undefined),
        ) as Record<string, string | number>;
      }
    }

    if (issues.length > 0) {
      problems.push({ rowNumber: r, message: issues.join("; ") });
      continue;
    }
    if (regNote) parsedVehicle.regNote = regNote;
    if (!parsedPolicy.policyNo) {
      warnings.push(
        "No policy number: this row is matched on client, due date, insurer and vehicle when imported again",
      );
    }
    rows.push({
      rowNumber: r,
      client: {
        name: name!,
        ...(client.mobile ? { mobile: client.mobile } : {}),
        ...(client.email ? { email: client.email } : {}),
      },
      vehicle: parsedVehicle,
      policy: parsedPolicy,
      warnings,
    });
  }

  return { rows, problems, ignoredColumns, totalRows };
}
