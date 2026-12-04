"use client";

import { ChevronDown } from "./icons";
import { useState, type FormEvent } from "react";
import { clientInputSchema, policyInputSchema } from "@cm/shared";
import { ApiError, createClient } from "../lib/clientsApi";
import type { PolicyDto, PolicyPayload } from "../lib/policiesApi";
import { ClientPicker, type PickedClient } from "./ClientPicker";

type Kind = "text" | "date" | "money" | "int" | "textarea" | "policyType";
interface FieldDef {
  key: string;
  label: string;
  kind: Kind;
}

const ESSENTIAL: FieldDef[] = [
  { key: "dueDate", label: "Due date", kind: "date" },
  { key: "insurer", label: "Insurer", kind: "text" },
  { key: "regNo", label: "Vehicle registration no", kind: "text" },
  { key: "makeModel", label: "Vehicle make / model", kind: "text" },
  { key: "policyNo", label: "Policy no", kind: "text" },
];

const MORE: FieldDef[] = [
  { key: "policyType", label: "Policy type", kind: "policyType" },
  { key: "product", label: "Product", kind: "text" },
  { key: "subProduct", label: "Sub product", kind: "text" },
  { key: "proposalNo", label: "Proposal no", kind: "text" },
  { key: "startDate", label: "Start date", kind: "date" },
  { key: "endDate", label: "End date", kind: "date" },
  { key: "issuanceDate", label: "Issuance date", kind: "date" },
  { key: "loginDate", label: "Login date", kind: "date" },
  { key: "netPremium", label: "Net premium", kind: "money" },
  { key: "gstAmt", label: "GST amount", kind: "money" },
  { key: "grossPremium", label: "Gross premium", kind: "money" },
  { key: "sumAssured", label: "Sum assured", kind: "money" },
  { key: "odPremium", label: "OD premium", kind: "money" },
  { key: "tpPremium", label: "TP premium", kind: "money" },
  { key: "ncbPercent", label: "NCB %", kind: "int" },
  { key: "commissionBasedOn", label: "Commission based on", kind: "text" },
  { key: "creditedPremium", label: "Credited premium", kind: "money" },
  { key: "paymentMode", label: "Payment mode", kind: "text" },
  { key: "premiumPaymentMode", label: "Premium payment mode", kind: "text" },
  { key: "associateCode", label: "Associate code", kind: "text" },
  { key: "associateName", label: "Associate name", kind: "text" },
  { key: "rmSaName", label: "RM / SA name", kind: "text" },
  { key: "bmName", label: "BM name", kind: "text" },
  { key: "policyCopyStatus", label: "Policy copy status", kind: "text" },
  { key: "issueStatus", label: "Issue status", kind: "text" },
  { key: "refName", label: "Reference name", kind: "text" },
  { key: "refMobile", label: "Reference mobile", kind: "text" },
  { key: "intermediaryName", label: "Intermediary name", kind: "text" },
  { key: "notes", label: "Notes", kind: "textarea" },
];

const SCALAR_KEYS = [...ESSENTIAL, ...MORE]
  .map((f) => f.key)
  .filter((k) => k !== "regNo" && k !== "makeModel");
const PLACEHOLDERS: Record<string, string> = {
  insurer: "e.g. TATA AIG General Insurance",
  regNo: "e.g. MH04AB1234",
  makeModel: "e.g. Maruti Suzuki Ertiga VXI",
  policyNo: "Policy number",
  product: "e.g. Private Car",
  subProduct: "e.g. Comprehensive",
  proposalNo: "Proposal number",
  netPremium: "0.00",
  gstAmt: "0.00",
  grossPremium: "0.00",
  sumAssured: "0.00",
  odPremium: "0.00",
  tpPremium: "0.00",
  ncbPercent: "0 to 100",
  commissionBasedOn: "e.g. OD or Net",
  creditedPremium: "0.00",
  paymentMode: "e.g. Online",
  premiumPaymentMode: "e.g. Annual",
  associateCode: "Associate code",
  associateName: "Associate name",
  rmSaName: "RM or SA name",
  bmName: "Branch manager name",
  policyCopyStatus: "e.g. Received",
  issueStatus: "e.g. Issued",
  refName: "Who referred this client, or Direct",
  refMobile: "Reference's number, or Direct",
  intermediaryName: "e.g. broker or platform name",
  notes: "Anything worth remembering about this policy",
};

const PLACEHOLDER_ID = "00000000-0000-4000-8000-000000000000";

const inputClass = "field";

function startValues(initial?: PolicyDto): Record<string, string> {
  const out: Record<string, string> = {
    regNo: initial?.vehicle?.regNo ?? "",
    makeModel: initial?.vehicle?.makeModel ?? "",
  };
  for (const key of SCALAR_KEYS) {
    const v = (initial as unknown as Record<string, unknown> | undefined)?.[key];
    out[key] = v === null || v === undefined ? "" : String(v);
  }
  return out;
}

export function PolicyForm({
  initial,
  initialClient,
  onSubmit,
}: {
  initial?: PolicyDto;
  initialClient?: PickedClient;
  onSubmit: (payload: PolicyPayload) => Promise<void>;
}) {
  const [client, setClient] = useState<PickedClient | null>(
    initialClient ??
      (initial
        ? {
            kind: "existing",
            id: initial.clientId,
            name: initial.client.name,
            mobile: initial.client.mobile,
          }
        : null),
  );
  const [values, setValues] = useState(() => startValues(initial));
  const [showMore, setShowMore] = useState(() =>
    MORE.some((f) => Boolean((startValues(initial) as Record<string, string>)[f.key])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key: string, v: string) => setValues((s) => ({ ...s, [key]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError("");

    const found: Record<string, string> = {};
    if (!client) found.clientId = "Choose a client";
    if (!values.dueDate) found.dueDate = "Due date is required";
    const candidate: Record<string, unknown> = {
      clientId: client?.kind === "existing" ? client.id : PLACEHOLDER_ID,
      vehicle: { regNo: values.regNo, makeModel: values.makeModel },
    };
    for (const key of SCALAR_KEYS) candidate[key] = values[key];
    const parsed = policyInputSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const head = String(issue.path[0]);
        const key = head === "vehicle" ? String(issue.path[1] ?? "regNo") : head;
        found[key] ??= issue.message;
      }
    }
    if (client?.kind === "new") {
      const check = clientInputSchema.safeParse({ name: client.name, mobile: client.mobile });
      if (!check.success)
        found.clientId ??= check.error.issues[0]?.message ?? "Check the client details";
    }
    if (Object.keys(found).length > 0 || !parsed.success || !client) {
      setErrors(found);
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      let clientId = client.kind === "existing" ? client.id : undefined;
      if (!clientId) {
        let created;
        try {
          created = await createClient({
            name: client.name,
            ...(client.mobile ? { mobile: client.mobile } : {}),
          });
        } catch (err) {
          const detail =
            err instanceof ApiError && err.fields ? Object.values(err.fields)[0] : undefined;
          setErrors({
            clientId:
              detail ?? (err instanceof Error ? err.message : "Could not create the client"),
          });
          setSaving(false);
          return;
        }
        clientId = created.id;
        // From here on this is an ordinary existing client: a retry reuses it, and picking
        // someone else with Change replaces it, so the created one is never used by mistake.
        setClient({
          kind: "existing",
          id: created.id,
          name: client.name,
          mobile: client.mobile || null,
        });
      }
      const payload: PolicyPayload = { ...parsed.data, clientId };
      const vehicle = parsed.data.vehicle;
      if (!vehicle || Object.values(vehicle).every((x) => x === undefined)) {
        if (initial?.vehicle) payload.vehicle = null;
        else delete payload.vehicle;
      }
      if (initial) {
        if (clientId === initial.clientId) delete payload.clientId;
        const before = initial as unknown as Record<string, unknown>;
        for (const key of SCALAR_KEYS) {
          const was = before[key];
          if (was !== null && was !== undefined && payload[key] === undefined) payload[key] = "";
        }
      }
      await onSubmit(payload);
      // Stay locked on success: the page is navigating away, and another tap would save twice.
    } catch (err) {
      if (err instanceof ApiError && err.code === "duplicate_policy_no")
        setErrors({ policyNo: err.message });
      else if (err instanceof ApiError && err.fields) {
        setErrors(err.fields);
        // An error about a field this form does not show must still be visible.
        const shown = new Set([...ESSENTIAL, ...MORE].map((f) => f.key).concat("clientId"));
        if (!Object.keys(err.fields).some((k) => shown.has(k))) setFormError(err.message);
      } else setFormError(err instanceof Error ? err.message : "Could not save. Try again.");
      setSaving(false);
    }
  }

  const row = (f: FieldDef) => {
    const id = `p-${f.key}`;
    const error = errors[f.key];
    const common = {
      id,
      value: values[f.key] ?? "",
      "aria-invalid": error ? (true as const) : undefined,
    };
    return (
      <div key={f.key} className={f.kind === "textarea" ? "sm:col-span-2 lg:col-span-3" : undefined}>
        <label htmlFor={id} className="label">
          {f.label}
        </label>
        {f.kind === "textarea" ? (
          <textarea
            {...common}
            placeholder={PLACEHOLDERS[f.key]}
            rows={3}
            onChange={(e) => set(f.key, e.target.value)}
            className="field"
          />
        ) : f.kind === "policyType" ? (
          <select {...common} onChange={(e) => set(f.key, e.target.value)} className={inputClass}>
            <option value="">Not set</option>
            <option value="New">New</option>
            <option value="Rollover">Rollover</option>
          </select>
        ) : (
          <input
            {...common}
            placeholder={PLACEHOLDERS[f.key]}
            type={f.kind === "date" ? "date" : "text"}
            inputMode={f.kind === "money" ? "decimal" : f.kind === "int" ? "numeric" : undefined}
            autoComplete="off"
            onChange={(e) => set(f.key, e.target.value)}
            className={inputClass}
          />
        )}
        {error && <p className="field-error">{error}</p>}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="page enter">
      <div className="card mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <ClientPicker value={client} onChange={setClient} error={errors.clientId} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{ESSENTIAL.map(row)}</div>

      <button
        type="button"
        onClick={() => setShowMore((s) => !s)}
        aria-expanded={showMore}
        className="flex min-h-11 w-full items-center justify-between gap-1 border-t border-line pt-3 text-sm font-bold text-accent-ink"
      >
        More details{" "}
        <ChevronDown
          size={18}
          aria-hidden
          className={`transition-transform ${showMore ? "rotate-180" : ""}`}
        />
      </button>
      {showMore && (
        <div className="enter grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{MORE.map(row)}</div>
      )}

      {formError && (
        <p role="alert" className="alert-error">
          {formError}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="btn btn-primary btn-lg w-full sm:w-auto sm:min-w-40"
      >
        {saving ? "Saving..." : "Save"}
      </button>
      </div>
    </form>
  );
}
