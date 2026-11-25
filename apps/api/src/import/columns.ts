/**
 * The 46 columns of the renewal workbook, in the original order. This one list drives both the
 * import (what each column means) and the export (header text, order, cell format).
 */
export type ColumnKind =
  | "none" // not imported (regenerated on export)
  | "text"
  | "date"
  | "money"
  | "int"
  | "phone"
  | "status" // renewal status words
  | "policyType"
  | "ccgvw"; // number or text like 798/2120, kept as text

export interface ColumnDef {
  /** Header text exactly as in the workbook (note "Remarks " has a trailing space). */
  header: string;
  /** "policy.x", "client.x", "vehicle.x", or null for columns that are not imported. */
  target: string | null;
  kind: ColumnKind;
}

const c = (header: string, target: string | null, kind: ColumnKind): ColumnDef => ({
  header,
  target,
  kind,
});

export const COLUMNS: readonly ColumnDef[] = [
  c("Sr. No", null, "none"),
  c("Policy Type", "policy.policyType", "policyType"),
  c("LOB", "policy.lob", "text"),
  c("Associate Code", "policy.associateCode", "text"),
  c("Associate Name", "policy.associateName", "text"),
  c("RM/SA Name", "policy.rmSaName", "text"),
  c("BM Name", "policy.bmName", "text"),
  c("Proposal No", "policy.proposalNo", "text"),
  c("Policy No", "policy.policyNo", "text"),
  c("Payment Mode", "policy.paymentMode", "text"),
  c("Premium Payment Mode", "policy.premiumPaymentMode", "text"),
  c("Customer Name", "client.name", "text"),
  c("Mobile No", "client.mobile", "phone"),
  c("Email ID", "client.email", "text"),
  c("Product Name", "policy.product", "text"),
  c("Sub Product Name", "policy.subProduct", "text"),
  c("Insurance Company", "policy.insurer", "text"),
  c("Premium Payment Term", "policy.premiumPaymentTerm", "int"),
  c("Policy Term", "policy.policyTerm", "int"),
  c("Login Date", "policy.loginDate", "date"),
  c("Issuance Date", "policy.issuanceDate", "date"),
  c("Start Date", "policy.startDate", "date"),
  c("End Date", "policy.endDate", "date"),
  c("Due Date", "policy.dueDate", "date"),
  c("Due Month", null, "none"),
  c("Net Premium", "policy.netPremium", "money"),
  c("GST AMT", "policy.gstAmt", "money"),
  c("Gross Premium", "policy.grossPremium", "money"),
  c("Sum Assured", "policy.sumAssured", "money"),
  c("Vehicle Reg No", "vehicle.regNo", "text"),
  c("Vehicle Reg Date", "vehicle.regYear", "int"),
  c("VehicleMakeModel", "vehicle.makeModel", "text"),
  c("Engine No", "vehicle.engineNo", "text"),
  c("Chassis No", "vehicle.chassisNo", "text"),
  c("CC/GVW", "vehicle.ccGvw", "ccgvw"),
  c("Fuel Type", "vehicle.fuel", "text"),
  c("SeatingCapacity", "vehicle.seating", "int"),
  c("ODPremiumAmt", "policy.odPremium", "money"),
  c("TPPremiumAmt", "policy.tpPremium", "money"),
  c("Status", "policy.issueStatus", "text"), // first Status column
  c("Policy Copy", "policy.policyCopyStatus", "text"),
  c("NCB%", "policy.ncbPercent", "int"),
  c("Comission Based On", "policy.commissionBasedOn", "text"),
  c("Credited Premium", "policy.creditedPremium", "money"),
  c("Status", "policy.renewalStatus", "status"), // second Status column
  c("Remarks ", "policy.notes", "text"),
];

export const normalizeHeader = (h: string) => h.trim().split(/\s+/).join(" ").toLowerCase();

const STATUS_WORDS: Record<string, string> = {
  "follow up": "follow_up",
  followup: "follow_up",
  follow_up: "follow_up",
  promised: "promised",
  renewed: "renewed",
  lost: "lost",
};

/** Workbook words ("follow up") to the stored status. Blank means still following up. */
export function parseRenewalStatus(text: string | undefined): string {
  if (!text) return "follow_up";
  const key = normalizeHeader(text);
  return STATUS_WORDS[key] ?? "other";
}

/** Stored status back to the workbook's words. */
export function renewalStatusLabel(status: string): string {
  return status === "follow_up" ? "follow up" : status;
}
