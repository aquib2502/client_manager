import ExcelJS from "exceljs";
import { z } from "zod";
import { addDays, addYearsClamped, isValidDay, policyInputSchema, tenDigitMobile } from "@cm/shared";
import { matchHeadings, parseRenewalStatus, type FieldDef, type HeadingMatch } from "./columns";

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
  /** Sum Assured was worked out as Net + GST (sheets without a Gross Premium column). */
  derivedSum?: boolean;
}

export interface ParsedWorkbook {
  rows: ParsedRow[];
  problems: RowProblem[];
  ignoredColumns: string[];
  /** Headings that were read despite a spelling difference. */
  columnNotes: string[];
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

function toPhone(v: unknown): string | null {
  let t = typeof v === "number" ? String(Math.trunc(v)) : String(v).trim();
  if (t.endsWith(".0")) t = t.slice(0, -2);
  return tenDigitMobile(t);
}

type Converted = string | number | undefined;

function convert(field: FieldDef, v: unknown): Converted {
  if (isBlank(v)) return undefined;
  switch (field.kind) {
    case "date":
      return toDay(v);
    case "regDate":
      // Older sheets only give the year.
      if (/^(19|20)[0-9]{2}$/.test(String(v).trim())) return Number(v);
      return toDay(v);
    case "money": {
      const n = toNumber(v);
      if (n < 0) throw new CellIssue(`"${String(v)}" cannot be negative`);
      return n;
    }
    case "int": {
      const n = toNumber(v);
      if (!Number.isInteger(n)) throw new CellIssue(`"${String(v)}" must be a whole number`);
      return n;
    }
    case "phone": {
      const phone = toPhone(v);
      if (!phone) throw new CellIssue(`"${String(v).trim()}" is not a 10 digit mobile number`);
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

/** The heading row is whichever of the first rows has the most headings we recognise. */
function findHeadings(sheet: ExcelJS.Worksheet) {
  let best: { row: number; matches: HeadingMatch[]; ignored: string[] } | null = null;
  for (let r = 1; r <= Math.min(10, sheet.rowCount); r++) {
    const headings: { col: number; text: string }[] = [];
    sheet.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      let text = "";
      try {
        text = String(visible(cell.value) ?? "");
      } catch {
        // an error cell is not a heading
      }
      if (text.trim() !== "") headings.push({ col, text });
    });
    const found = matchHeadings(headings);
    if (!best || found.matches.length > best.matches.length) best = { row: r, ...found };
  }
  return best;
}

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

  const headings = findHeadings(sheet);
  if (!headings || !headings.matches.some((m) => m.field.target === "client.name")) {
    throw new ImportError(
      "Could not find the expected columns. The sheet needs a heading row with at least Customer Name.",
    );
  }
  if (sheet.rowCount - headings.row > MAX_DATA_ROWS) {
    throw new ImportError(`The file has more than 20,000 rows. Split it into smaller files.`);
  }
  const { matches, ignored: ignoredColumns } = headings;
  const columnNotes = matches
    .filter((m) => m.guessed)
    .map((m) => `Read the column "${m.heading.trim()}" as ${m.field.label}.`);
  const hasGross = matches.some((m) => m.field.target === "policy.grossPremium");
  const labelOf = new Map(matches.map((m) => [m.field.target, m.field.label]));

  const rows: ParsedRow[] = [];
  const problems: RowProblem[] = [];
  let totalRows = 0;

  for (let r = headings.row + 1; r <= sheet.rowCount; r++) {
    const excelRow = sheet.getRow(r);
    const warnings: string[] = [];
    const client: Record<string, string | undefined> = {};
    const vehicle: Record<string, string | number | undefined> = {};
    const policy: Record<string, string | number | undefined> = {};
    const bucketOf = (name: string) =>
      name === "client" ? client : name === "vehicle" ? vehicle : policy;
    let anyValue = false;

    // A bad value is left out with a warning; it never costs the whole row.
    for (const { col, field } of matches) {
      if (!field.target) continue; // a pre-numbered serial column does not make a row
      try {
        const value = visible(excelRow.getCell(col).value);
        if (isBlank(value)) continue;
        anyValue = true;
        const [bucket, key] = field.target.split(".") as [string, string];
        bucketOf(bucket)[key] = convert(field, value) as never;
      } catch (e) {
        if (!(e instanceof CellIssue)) throw e;
        anyValue = true;
        warnings.push(`${field.label}: ${e.message}; left blank`);
      }
    }

    if (!anyValue) continue;
    totalRows++;

    // "NEW MUMBAI MH 47" means "not registered yet": keep the text, never use it to match vehicles.
    let regNote: string | undefined;
    if (typeof vehicle.regNo === "string" && vehicle.regNo.toLowerCase().startsWith("new ")) {
      regNote = vehicle.regNo;
      vehicle.regNo = undefined;
    }
    if (typeof vehicle.regDate === "number") {
      vehicle.regYear = vehicle.regDate;
      vehicle.regDate = undefined;
    } else if (typeof vehicle.regDate === "string") {
      vehicle.regYear = Number(vehicle.regDate.slice(0, 4));
    }
    const joined = [vehicle.make, vehicle.model, vehicle.variant].filter(Boolean).join(" ");
    if (joined && !vehicle.makeModel) vehicle.makeModel = joined;

    if (client.email && !z.email().safeParse(client.email).success) {
      warnings.push(`Email "${client.email}" is not valid; left blank`);
      client.email = undefined;
    }

    if (!policy.endDate && !policy.dueDate && typeof policy.startDate === "string") {
      policy.endDate = addDays(addYearsClamped(policy.startDate, 1), -1);
      warnings.push(`No end date; used one year from the start date (${policy.endDate})`);
    }
    const dueDate = policy.dueDate ?? policy.endDate;

    let derivedSum = false;
    if (!hasGross && typeof policy.netPremium === "number" && typeof policy.gstAmt === "number") {
      const total = (Math.round(policy.netPremium * 100) + Math.round(policy.gstAmt * 100)) / 100;
      if (typeof policy.sumAssured === "number" && Math.abs(policy.sumAssured - total) > 1) {
        warnings.push(`Sum Assured ${policy.sumAssured} in the sheet; used Net + GST = ${total}`);
      }
      policy.sumAssured = total;
      policy.grossPremium = total;
      derivedSum = true;
    }

    const name = client.name?.trim();
    const blocking: string[] = [];
    if (!name) blocking.push("Customer Name is missing");
    else if (name.length > 200) blocking.push("Customer Name is too long (max 200 characters)");
    if (!dueDate) blocking.push("No policy start or end date");
    if (blocking.length > 0) {
      problems.push({ rowNumber: r, message: blocking.join("; ") });
      continue;
    }

    // Values outside the allowed range are dropped (with a warning) and the row is checked again.
    const check = () =>
      policyInputSchema.safeParse({ clientId: PLACEHOLDER_CLIENT, ...policy, dueDate, vehicle });
    let result = check();
    for (let attempt = 0; !result.success && attempt < 3; attempt++) {
      for (const issue of result.error.issues) {
        const inVehicle = issue.path[0] === "vehicle";
        const key = String(issue.path[inVehicle ? 1 : 0]);
        const label = labelOf.get(`${inVehicle ? "vehicle" : "policy"}.${key}`) ?? key;
        warnings.push(`${label}: ${issue.message}; left blank`);
        delete (inVehicle ? vehicle : policy)[key];
      }
      result = check();
    }
    if (!result.success) {
      problems.push({ rowNumber: r, message: result.error.issues.map((i) => i.message).join("; ") });
      continue;
    }

    const { clientId: _client, vehicle: v, ...rest } = result.data;
    void _client;
    const parsedPolicy = Object.fromEntries(Object.entries(rest).filter(([, x]) => x !== undefined));
    const parsedVehicle = Object.fromEntries(
      Object.entries(v ?? {}).filter(([, x]) => x !== undefined),
    ) as Record<string, string | number>;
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
      derivedSum,
    });
  }

  return { rows, problems, ignoredColumns, columnNotes, totalRows };
}
