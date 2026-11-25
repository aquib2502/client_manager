import type { Prisma, PrismaClient } from "@prisma/client";
import { mobileKey } from "@cm/shared";
import type { ParsedRow, ParsedWorkbook, RowProblem } from "./parse";

export interface ImportReport {
  dryRun: boolean;
  totalRows: number;
  created: { clients: number; vehicles: number; policies: number };
  updated: { policies: number };
  unchanged: number;
  skipped: RowProblem[];
  warnings: { rowNumber: number; message: string }[];
  ignoredColumns: string[];
  notes: string[];
}

type Tx = Prisma.TransactionClient;

const DAY_KEYS = new Set(["loginDate", "issuanceDate", "startDate", "endDate", "dueDate"]);
/** Progress made in the app: an old sheet must never overwrite it on re-import. */
const KEEP_ON_UPDATE = new Set(["renewalStatus"]);
const VEHICLE_KEYS = ["makeModel", "regYear", "fuel", "ccGvw", "seating", "engineNo", "chassisNo"];

const toDb = (key: string, value: unknown) =>
  DAY_KEYS.has(key) ? new Date(`${String(value)}T00:00:00.000Z`) : value;

function sameValue(key: string, existing: unknown, incoming: unknown): boolean {
  if (DAY_KEYS.has(key)) {
    return (existing instanceof Date ? existing.toISOString().slice(0, 10) : null) === incoming;
  }
  if (existing && typeof existing === "object" && "toNumber" in existing) {
    return (existing as { toNumber(): number }).toNumber() === incoming;
  }
  return existing === incoming;
}

class Rollback extends Error {
  constructor(public report: ImportReport) {
    super("rollback");
  }
}

/** Phone numbers that appear on more than one customer name (kept as separate clients). */
function sharedPhoneCount(rows: ParsedRow[]): number {
  const names = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.client.mobile) continue;
    const key = mobileKey(r.client.mobile);
    const set = names.get(key) ?? new Set<string>();
    set.add(r.client.name.trim().toLowerCase());
    names.set(key, set);
  }
  return [...names.values()].filter((s) => s.size > 1).length;
}

async function resolveClient(tx: Tx, row: ParsedRow, report: ImportReport): Promise<string> {
  const { name, mobile, email } = row.client;
  const candidates = await tx.client.findMany({
    where: { deletedAt: null, name: { equals: name.trim(), mode: "insensitive" } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  let match: (typeof candidates)[number] | undefined;
  if (mobile) {
    const key = mobileKey(mobile);
    match =
      candidates.find((c) => c.mobile && mobileKey(c.mobile) === key) ??
      candidates.find((c) => !c.mobile);
  } else if (candidates.length === 1) {
    match = candidates[0];
  } else if (candidates.length > 1) {
    match = candidates[0];
    report.warnings.push({
      rowNumber: row.rowNumber,
      message: `Several clients are named "${name.trim()}" and this row has no phone; used the oldest one`,
    });
  }

  if (!match) {
    report.created.clients++;
    const created = await tx.client.create({
      data: { name: name.trim(), mobile: mobile ?? null, email: email ?? null },
      select: { id: true },
    });
    return created.id;
  }
  // Fill what the existing client is missing; never overwrite what is there.
  const fill: Record<string, string> = {};
  if (mobile && !match.mobile) fill.mobile = mobile;
  if (email && !match.email) fill.email = email;
  if (Object.keys(fill).length > 0) await tx.client.update({ where: { id: match.id }, data: fill });
  return match.id;
}

const VEHICLE_LABELS: Record<string, string> = {
  makeModel: "make/model",
  regYear: "registration year",
  fuel: "fuel",
  ccGvw: "CC/GVW",
  seating: "seating",
  engineNo: "engine no",
  chassisNo: "chassis no",
};

/** Fill blanks on an existing vehicle; where the file disagrees, keep the data and warn. */
async function fillVehicle(
  tx: Tx,
  id: string,
  row: ParsedRow,
  report: ImportReport,
): Promise<void> {
  const existing = await tx.vehicle.findUniqueOrThrow({ where: { id } });
  const current = existing as unknown as Record<string, unknown>;
  const fill: Record<string, unknown> = {};
  for (const key of VEHICLE_KEYS) {
    const incoming = row.vehicle[key];
    if (incoming === undefined) continue;
    if (current[key] == null) fill[key] = incoming;
    else if (String(current[key]) !== String(incoming)) {
      report.warnings.push({
        rowNumber: row.rowNumber,
        message: `Vehicle ${existing.regNo ?? existing.regNote ?? ""} already has ${VEHICLE_LABELS[key]} "${String(current[key])}" from another row; this row says "${String(incoming)}" (kept the first)`,
      });
    }
  }
  if (Object.keys(fill).length > 0) await tx.vehicle.update({ where: { id }, data: fill });
}

async function resolveVehicle(
  tx: Tx,
  row: ParsedRow,
  existingVehicleId: string | null,
  report: ImportReport,
): Promise<string | null> {
  const v = row.vehicle;
  if (typeof v.regNo === "string") {
    const found = await tx.vehicle.findUnique({ where: { regNo: v.regNo }, select: { id: true } });
    if (found) {
      await fillVehicle(tx, found.id, row, report);
      return found.id;
    }
  } else if (existingVehicleId) {
    await fillVehicle(tx, existingVehicleId, row, report);
    return existingVehicleId;
  } else if (Object.keys(v).length === 0) {
    return null;
  }
  report.created.vehicles++;
  const created = await tx.vehicle.create({
    data: v as Prisma.VehicleCreateInput,
    select: { id: true },
  });
  return created.id;
}

async function applyRow(tx: Tx, row: ParsedRow, report: ImportReport): Promise<void> {
  const policyNo = typeof row.policy.policyNo === "string" ? row.policy.policyNo : null;
  const existing = policyNo ? await tx.policy.findUnique({ where: { policyNo } }) : null;

  const clientId = await resolveClient(tx, row, report);
  const vehicleId = await resolveVehicle(tx, row, existing?.vehicleId ?? null, report);

  const incoming: Record<string, unknown> = { clientId, vehicleId };
  for (const [key, value] of Object.entries(row.policy)) incoming[key] = value;

  for (const w of row.warnings) report.warnings.push({ rowNumber: row.rowNumber, message: w });

  if (!existing) {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(incoming)) data[key] = toDb(key, value);
    await tx.policy.create({ data: data as Prisma.PolicyUncheckedCreateInput });
    report.created.policies++;
    return;
  }

  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (KEEP_ON_UPDATE.has(key) || value === undefined || value === null) continue; // blanks never erase
    if (!sameValue(key, (existing as Record<string, unknown>)[key], value))
      changes[key] = toDb(key, value);
  }
  if (Object.keys(changes).length === 0) {
    report.unchanged++;
    return;
  }
  await tx.policy.update({
    where: { id: existing.id },
    data: changes as Prisma.PolicyUncheckedUpdateInput,
  });
  report.updated.policies++;
}

/**
 * Applies the parsed rows in ONE transaction. A dry run does exactly the same work and then rolls
 * back, so the preview always matches what the real import will do.
 */
export async function runImport(
  db: PrismaClient,
  parsed: ParsedWorkbook,
  opts: { dryRun: boolean },
): Promise<ImportReport> {
  const report: ImportReport = {
    dryRun: opts.dryRun,
    totalRows: parsed.totalRows,
    created: { clients: 0, vehicles: 0, policies: 0 },
    updated: { policies: 0 },
    unchanged: 0,
    skipped: parsed.problems,
    warnings: [],
    ignoredColumns: parsed.ignoredColumns,
    notes: [],
  };
  const shared = sharedPhoneCount(parsed.rows);
  if (shared > 0) {
    report.notes.push(
      `${shared} phone number${shared === 1 ? "" : "s"} appear${shared === 1 ? "s" : ""} on more than one customer name; they were kept as separate clients.`,
    );
  }

  try {
    await db.$transaction(
      async (tx) => {
        for (const row of parsed.rows) await applyRow(tx, row, report);
        if (opts.dryRun) throw new Rollback(report);
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  } catch (err) {
    if (err instanceof Rollback) return err.report;
    throw err;
  }
  return report;
}
