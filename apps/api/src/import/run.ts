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

const DAY_KEYS = new Set(["loginDate", "issuanceDate", "startDate", "endDate", "dueDate", "regDate"]);
/** Progress made in the app: an old sheet must never overwrite it on re-import. */
const KEEP_ON_UPDATE = new Set(["renewalStatus"]);
const VEHICLE_KEYS = ["makeModel",
  "make",
  "model",
  "variant",
  "regDate", "regYear", "fuel", "ccGvw", "seating", "engineNo", "chassisNo"];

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
  make: "make",
  model: "model",
  variant: "variant",
  regDate: "registration date",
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
    if (current[key] == null) fill[key] = toDb(key, incoming);
    else if (!sameValue(key, current[key], incoming)) {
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
  report: ImportReport,
): Promise<string | null> {
  const v = row.vehicle;
  if (typeof v.regNo === "string") {
    const found = await tx.vehicle.findUnique({ where: { regNo: v.regNo }, select: { id: true } });
    if (found) {
      await fillVehicle(tx, found.id, row, report);
      return found.id;
    }
  } else if (Object.keys(v).length === 0) {
    return null;
  }
  report.created.vehicles++;
  const data = Object.fromEntries(Object.entries(v).map(([key, value]) => [key, toDb(key, value)]));
  const created = await tx.vehicle.create({
    data: data as Prisma.VehicleCreateInput,
    select: { id: true },
  });
  return created.id;
}

/** The policy already exists: keep its client, and warn when the file names someone else. */
async function checkClient(tx: Tx, clientId: string, row: ParsedRow, report: ImportReport) {
  const client = await tx.client.findUnique({ where: { id: clientId } });
  if (!client) return;
  const norm = (n: string) => n.trim().split(" ").filter(Boolean).join(" ").toLowerCase();
  if (norm(client.name) !== norm(row.client.name)) {
    report.warnings.push({
      rowNumber: row.rowNumber,
      message: `Policy belongs to "${client.name}" in the app but the file says "${row.client.name}" (kept "${client.name}")`,
    });
  } else if (
    row.client.mobile &&
    client.mobile &&
    mobileKey(client.mobile) !== mobileKey(row.client.mobile)
  ) {
    report.warnings.push({
      rowNumber: row.rowNumber,
      message: `"${client.name}" has phone ${client.mobile} in the app but the file says ${row.client.mobile} (kept the app's number)`,
    });
  }
}

/** The policy already exists: keep its vehicle (filling blanks); attach one only if it had none. */
async function keepOrAttachVehicle(
  tx: Tx,
  row: ParsedRow,
  vehicleId: string | null,
  report: ImportReport,
): Promise<string | null> {
  if (!vehicleId) return resolveVehicle(tx, row, report);
  const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
  if (
    vehicle?.regNo &&
    typeof row.vehicle.regNo === "string" &&
    vehicle.regNo !== row.vehicle.regNo
  ) {
    report.warnings.push({
      rowNumber: row.rowNumber,
      message: `Vehicle has registration ${vehicle.regNo} in the app but the file says ${row.vehicle.regNo} (kept ${vehicle.regNo})`,
    });
  }
  await fillVehicle(tx, vehicleId, row, report);
  return vehicleId;
}

/** A row without a policy number matches an earlier import of the same policy: same client, due date, insurer and car. */
async function findNumberlessMatch(tx: Tx, row: ParsedRow, clientId: string) {
  const dueDate = String(row.policy.dueDate);
  const insurer = typeof row.policy.insurer === "string" ? row.policy.insurer : null;
  const candidates = await tx.policy.findMany({
    where: {
      policyNo: null,
      deletedAt: null,
      clientId,
      dueDate: toDb("dueDate", dueDate) as Date,
      insurer,
    },
    include: { vehicle: true },
    orderBy: { createdAt: "asc" },
  });
  const v = row.vehicle;
  return candidates.find((c) => {
    if (typeof v.regNo === "string") return c.vehicle?.regNo === v.regNo;
    if (typeof v.regNote === "string")
      return c.vehicle?.regNote === v.regNote && c.vehicle.makeModel === (v.makeModel ?? null);
    if (Object.keys(v).length === 0) return c.vehicle === null;
    return (
      c.vehicle !== null &&
      c.vehicle.regNo === null &&
      c.vehicle.makeModel === (v.makeModel ?? null)
    );
  });
}

async function applyRow(tx: Tx, row: ParsedRow, report: ImportReport): Promise<void> {
  for (const w of row.warnings) report.warnings.push({ rowNumber: row.rowNumber, message: w });

  const policyNo = typeof row.policy.policyNo === "string" ? row.policy.policyNo : null;
  let existing = policyNo ? await tx.policy.findUnique({ where: { policyNo } }) : null;

  if (existing?.deletedAt) {
    // Never update something the owner deleted, and never hide that the row was not used.
    report.skipped.push({
      rowNumber: row.rowNumber,
      message: `Policy ${policyNo} was deleted in the app. Restore it first if this row should update it.`,
    });
    return;
  }

  let clientId: string;
  if (existing) {
    clientId = existing.clientId; // an existing policy keeps its client
    await checkClient(tx, clientId, row, report);
  } else {
    clientId = await resolveClient(tx, row, report);
    if (!policyNo) existing = (await findNumberlessMatch(tx, row, clientId)) ?? null;
  }

  if (!existing) {
    const vehicleId = await resolveVehicle(tx, row, report);
    const data: Record<string, unknown> = { clientId, vehicleId };
    for (const [key, value] of Object.entries(row.policy)) data[key] = toDb(key, value);
    await tx.policy.create({ data: data as Prisma.PolicyUncheckedCreateInput });
    report.created.policies++;
    return;
  }

  const vehicleId = await keepOrAttachVehicle(tx, row, existing.vehicleId, report);
  const incoming: Record<string, unknown> = { ...row.policy };
  // The new sheet's Sum Assured is Net + GST. Never let it replace a different, older sum assured.
  const old = existing.sumAssured?.toNumber();
  if (row.derivedSum && old !== undefined && old !== existing.grossPremium?.toNumber()) {
    delete incoming.sumAssured;
  }
  if (!existing.vehicleId && vehicleId) incoming.vehicleId = vehicleId;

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
  report.notes.push(...parsed.columnNotes);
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
