/**
 * Two separate things:
 *  - FIELDS: what the import understands. Headings are matched loosely (case, spaces, dots and small
 *    spelling mistakes do not matter), so both the old and the new sheet can be imported.
 *  - EXPORT_COLUMNS: the owner's current sheet, exactly, which is what the export writes.
 */
export type FieldKind =
  | "none" // recognised, but not imported
  | "text"
  | "date"
  | "regDate" // a full date, or only the year in older sheets
  | "money"
  | "int"
  | "phone"
  | "status" // renewal status words
  | "policyType"
  | "ccgvw"; // number or text like 798/2120, kept as text

export interface FieldDef {
  /** "policy.x", "client.x", "vehicle.x", or null for columns that are not imported. */
  target: string | null;
  kind: FieldKind;
  /** Name used in messages. */
  label: string;
  /** Accepted headings; compared after removing case, spaces and punctuation. */
  names: string[];
}

const f = (target: string | null, kind: FieldKind, label: string, ...names: string[]): FieldDef => ({
  target,
  kind,
  label,
  names: [label, ...names].map(headingKey),
});

export function headingKey(heading: string): string {
  return heading.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export const FIELDS: readonly FieldDef[] = [
  f(null, "none", "SR NO", "Serial No", "S No", "Sl No"),
  f(null, "none", "Due Month"),
  f("client.name", "text", "Customer Name", "Insured Name", "Client Name", "Name of Customer", "Name of Insured"),
  f("client.mobile", "phone", "Customer Mobile No", "Mobile No", "Mobile", "Mobile Number", "Customer Mobile", "Customer Mobile Number", "Contact No", "Phone No", "Phone"),
  f("client.email", "text", "Customer Email ID", "Email ID", "Email", "Customer Email"),
  f("policy.product", "text", "Product", "Product Name"),
  f("policy.policyNo", "text", "Policy No", "Policy Number"),
  f("policy.insurer", "text", "Insurer Name", "Insurance Company", "Insurer", "Insurance Company Name"),
  f("policy.subProduct", "text", "Plan Type", "Sub Product Name", "Sub Product"),
  f("vehicle.regNo", "text", "Registration No", "Vehicle Reg No", "Reg No", "Registration Number", "Vehicle Number", "Vehicle No"),
  f("vehicle.regDate", "regDate", "Registration Date", "Vehicle Reg Date", "Reg Date"),
  f("vehicle.make", "text", "Make"),
  f("vehicle.model", "text", "Model"),
  f("vehicle.variant", "text", "Variant Name", "Variant"),
  f("vehicle.makeModel", "text", "VehicleMakeModel", "Make Model"),
  f("policy.refName", "text", "REF NAME", "Reference Name", "Ref"),
  f("policy.refMobile", "text", "ref Mobile No", "Ref Mobile", "Reference Mobile No", "Ref Contact No"),
  f("policy.policyTerm", "int", "Policy Tenure", "Policy Term", "Tenure"),
  f("policy.ncbPercent", "int", "NCB", "NCB%"),
  f("policy.startDate", "date", "Policy Start Date", "Start Date", "Risk Start Date"),
  f("policy.endDate", "date", "Policy End Date", "End Date", "Expiry Date", "Policy Expiry Date"),
  f("policy.dueDate", "date", "Due Date"),
  f("policy.netPremium", "money", "Net Premium"),
  f("policy.gstAmt", "money", "GST AMT", "GST", "GST Amount"),
  f("policy.tpPremium", "money", "TP AMT", "TPPremiumAmt", "TP Premium", "TP Amount"),
  f("policy.odPremium", "money", "ODPremiumAmt", "OD Premium", "OD AMT"),
  f("policy.grossPremium", "money", "Gross Premium"),
  f("policy.sumAssured", "money", "Sum Assured", "Sum Insured", "IDV"),
  f("policy.intermediaryName", "text", "Intermediary Name", "Intermediary"),
  // Columns of the older sheet.
  f("policy.policyType", "policyType", "Policy Type"),
  f("policy.lob", "text", "LOB"),
  f("policy.associateCode", "text", "Associate Code"),
  f("policy.associateName", "text", "Associate Name"),
  f("policy.rmSaName", "text", "RM/SA Name"),
  f("policy.bmName", "text", "BM Name"),
  f("policy.proposalNo", "text", "Proposal No"),
  f("policy.paymentMode", "text", "Payment Mode"),
  f("policy.premiumPaymentMode", "text", "Premium Payment Mode"),
  f("policy.premiumPaymentTerm", "int", "Premium Payment Term"),
  f("policy.loginDate", "date", "Login Date"),
  f("policy.issuanceDate", "date", "Issuance Date"),
  f("vehicle.engineNo", "text", "Engine No"),
  f("vehicle.chassisNo", "text", "Chassis No"),
  f("vehicle.ccGvw", "ccgvw", "CC/GVW"),
  f("vehicle.fuel", "text", "Fuel Type"),
  f("vehicle.seating", "int", "SeatingCapacity"),
  f("policy.policyCopyStatus", "text", "Policy Copy"),
  f("policy.commissionBasedOn", "text", "Comission Based On", "Commission Based On"),
  f("policy.creditedPremium", "money", "Credited Premium"),
  f("policy.renewalStatus", "status", "Status", "Renewal Status", "Follow Up Status"),
  f("policy.issueStatus", "text", "Issue Status"),
  f("policy.notes", "text", "Remarks", "Remark", "Notes"),
];

/** Number of single-letter edits between two strings. */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(prev[j]! + 1, next[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = next;
  }
  return prev[b.length]!;
}

export interface HeadingMatch {
  col: number;
  field: FieldDef;
  /** True when the heading was only close to a known one. */
  guessed: boolean;
  heading: string;
}

/**
 * Exact matches (ignoring case, spaces and punctuation) are taken first; what is left over may match
 * with a small spelling mistake, but only when exactly one field is that close.
 */
export function matchHeadings(headings: { col: number; text: string }[]) {
  const matches: HeadingMatch[] = [];
  const used = new Set<FieldDef>();
  const left: { col: number; text: string }[] = [];
  const statusColumns = headings.filter((h) => headingKey(h.text) === "status");
  const issueStatus = FIELDS.find((x) => x.target === "policy.issueStatus")!;

  for (const h of headings) {
    const key = headingKey(h.text);
    // The older sheet has two "Status" columns: the first is the issue status.
    const field =
      key === "status" && statusColumns.length > 1 && h === statusColumns[0]
        ? issueStatus
        : FIELDS.find((x) => !used.has(x) && x.names.includes(key));
    if (field && !used.has(field)) {
      used.add(field);
      matches.push({ col: h.col, field, guessed: false, heading: h.text });
    } else left.push(h);
  }

  const ignored: string[] = [];
  for (const h of left) {
    const key = headingKey(h.text);
    const allowed = key.length >= 12 ? 2 : key.length >= 5 ? 1 : 0;
    const close = FIELDS.filter(
      (x) => !used.has(x) && x.names.some((n) => distance(n, key) <= allowed),
    );
    if (allowed > 0 && close.length === 1) {
      used.add(close[0]!);
      matches.push({ col: h.col, field: close[0]!, guessed: true, heading: h.text });
    } else ignored.push(h.text.trim());
  }
  return { matches, ignored };
}

const STATUS_WORDS: Record<string, string> = {
  followup: "follow_up",
  promised: "promised",
  renewed: "renewed",
  lost: "lost",
};

/** Sheet words ("follow up") to the stored status. Blank means still following up. */
export function parseRenewalStatus(text: string | undefined): string {
  if (!text || !text.trim()) return "follow_up";
  return STATUS_WORDS[headingKey(text)] ?? "other";
}

export interface ExportColumn {
  /** Exactly as in the owner's sheet, stray spaces included. Null = an empty spacer column. */
  header: string | null;
  field: string | null;
  format?: string;
}

const e = (header: string | null, field: string | null, format?: string): ExportColumn => ({
  header,
  field,
  format,
});

export const EXPORT_COLUMNS: readonly ExportColumn[] = [
  e("SR NO ", "srNo"),
  e("Customer Name", "name"),
  e("Customer Mobile No.", "mobile"),
  e("Customer Email ID", "email"),
  e("Product", "product"),
  e(" Policy No", "policyNo"),
  e("Insurer Name", "insurer"),
  e("Plan Type", "subProduct"),
  e("Registration No.", "regNo"),
  e("Registration Date", "regDate", "mm-dd-yy"),
  e("Make", "make"),
  e("Model", "model"),
  e("Variant Name", "variant"),
  e("REF NAME", "refName"),
  e("ref Mobile No", "refMobile"),
  e("Policy Tenure", "policyTerm"),
  e("NCB", "ncbPercent"),
  e("Policy start date ", "startDate", "mm-dd-yy"),
  e("Policy end  date .", "endDate", "mm-dd-yy"),
  e("Due Month", "dueMonth"),
  e("Net Premium", "netPremium", "#,##0.00"),
  e("GST AMT", "gstAmt", "#,##0"),
  e("TP AMT ", "tpPremium", "#,##0"),
  e("Sum Assured", "sumAssured", "#,##0"),
  e(null, null),
  e(null, null),
  e(null, null),
  e(null, null),
  e("Intermediary Name", "intermediaryName"),
];
