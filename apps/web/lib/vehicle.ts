export interface VehicleLike {
  regNo: string | null;
  /** "NEW MUMBAI MH 47" style text for a car that is not registered yet. */
  regNote?: string | null;
  makeModel: string | null;
}

export function vehicleLabel(v: VehicleLike | null): string {
  if (!v) return "No vehicle";
  const parts = [v.regNo ?? v.regNote, v.makeModel].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "No vehicle";
}
