import type { PrismaClient } from "@prisma/client";
import type { VehicleInput } from "@cm/shared";

type Db = Pick<PrismaClient, "vehicle">;

const VEHICLE_FIELDS = [
  "makeModel",
  "make",
  "model",
  "variant",
  "regYear",
  "fuel",
  "ccGvw",
  "seating",
  "engineNo",
  "chassisNo",
  "kind",
] as const;

/** Apply the vehicle details that were typed (other than the reg no) to an existing vehicle. */
export async function updateVehicleFields(db: Db, id: string, v: VehicleInput): Promise<void> {
  const data: Record<string, unknown> = {};
  for (const key of VEHICLE_FIELDS) if (v[key] !== undefined) data[key] = v[key];
  if (Object.keys(data).length > 0) await db.vehicle.update({ where: { id }, data });
}

/** Find the vehicle with this registration number (updating typed details), or create one. Null when nothing was given. */
export async function resolveVehicle(db: Db, v: VehicleInput): Promise<string | null> {
  if (v.regNo) {
    const found = await db.vehicle.findUnique({ where: { regNo: v.regNo }, select: { id: true } });
    if (found) {
      await updateVehicleFields(db, found.id, v);
      return found.id;
    }
  } else if (!Object.values(v).some((x) => x !== undefined)) {
    return null;
  }
  return (await db.vehicle.create({ data: v, select: { id: true } })).id;
}

/**
 * The owner edited the vehicle of an existing policy/deal. Details typed without a reg no belong to the
 * car it already has; a real reg no typed on a car that had none fills that car in; otherwise find or
 * create by reg no.
 */
export async function applyVehicleEdit(
  db: Db,
  currentVehicleId: string | null,
  typed: VehicleInput,
): Promise<string | null> {
  if (!typed.regNo && currentVehicleId) {
    await updateVehicleFields(db, currentVehicleId, typed);
    return currentVehicleId;
  }
  if (typed.regNo && currentVehicleId) {
    const taken = await db.vehicle.findUnique({
      where: { regNo: typed.regNo },
      select: { id: true },
    });
    const current = await db.vehicle.findUnique({
      where: { id: currentVehicleId },
      select: { regNo: true },
    });
    if (!taken && current && !current.regNo) {
      await db.vehicle.update({
        where: { id: currentVehicleId },
        data: { regNo: typed.regNo, regNote: null },
      });
      await updateVehicleFields(db, currentVehicleId, typed);
      return currentVehicleId;
    }
  }
  return resolveVehicle(db, typed);
}
