"use client";

import { useRef, useState, type FormEvent } from "react";
import { dealBaseSchema } from "@cm/shared";
import { ApiError } from "../lib/clientsApi";
import type { DealDto, DealPayload } from "../lib/dealsApi";
import { ChevronDown } from "./icons";
import { PartyField, partyError, partyFields, partyValue, type PartyValue } from "./PartyField";

type Kind = "text" | "money" | "int" | "date";
interface FieldDef {
  key: string;
  label: string;
  kind: Kind;
  placeholder?: string;
}

const VEHICLE: FieldDef[] = [
  { key: "regNo", label: "Registration no", kind: "text", placeholder: "e.g. MH04AB1234" },
  { key: "makeModel", label: "Make / model", kind: "text", placeholder: "e.g. Honda Activa 6G" },
];
const MONEY: FieldDef[] = [
  { key: "buyPrice", label: "Buy price", kind: "money", placeholder: "Rupees paid" },
  { key: "buyDate", label: "Buy date", kind: "date" },
];
const MORE: FieldDef[] = [
  { key: "regYear", label: "Year", kind: "int", placeholder: "e.g. 2019" },
  { key: "fuel", label: "Fuel", kind: "text", placeholder: "e.g. Petrol" },
  { key: "engineNo", label: "Engine no", kind: "text", placeholder: "Engine number" },
  { key: "chassisNo", label: "Chassis no", kind: "text", placeholder: "Chassis number" },
];
const TYPES = ["Car", "Bike", "Other"];
const VEHICLE_KEYS = ["regNo", "makeModel", "regYear", "fuel", "engineNo", "chassisNo", "kind"];
const DEAL_KEYS = ["buyPrice", "buyDate", "notes"];

function startValues(initial?: DealDto): Record<string, string> {
  const v = initial?.vehicle;
  const text = (x: unknown) => (x === null || x === undefined ? "" : String(x));
  return {
    regNo: text(v?.regNo ?? v?.regNote),
    makeModel: text(v?.makeModel),
    regYear: text(v?.regYear),
    fuel: text(v?.fuel),
    engineNo: text(v?.engineNo),
    chassisNo: text(v?.chassisNo),
    kind: text(v?.kind),
    buyPrice: text(initial?.buyPrice),
    buyDate: text(initial?.buyDate),
    notes: text(initial?.notes),
  };
}

export function DealForm({
  initial,
  onSubmit,
}: {
  initial?: DealDto;
  onSubmit: (payload: DealPayload) => Promise<void>;
}) {
  const [start] = useState(() => startValues(initial));
  const [values, setValues] = useState(start);
  const initialSeller = useRef<PartyValue>(partyValue(initial?.seller));
  const [seller, setSeller] = useState<PartyValue>(initialSeller.current);
  const [showMore, setShowMore] = useState(() =>
    [...MORE.map((f) => f.key), "notes"].some((k) => Boolean(start[k])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);

  const set = (key: string, v: string) => setValues((s) => ({ ...s, [key]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (locked.current) return;
    setFormError("");

    // New deal: send what was typed. Edit: also send "" for what was emptied, to clear it.
    const wanted = (k: string) => values[k] !== "" || (initial !== undefined && start[k] !== "");
    const vehicle: Record<string, unknown> = {};
    for (const k of VEHICLE_KEYS) {
      if (!wanted(k)) continue;
      if (k === "regYear") {
        vehicle[k] = values[k] ? Number(values[k]) : null;
      } else vehicle[k] = values[k];
    }
    const payload: DealPayload = { vehicle };
    for (const k of DEAL_KEYS) {
      if (!wanted(k)) continue;
      payload[k] = k === "buyPrice" && values[k] !== "" ? Number(values[k]) : values[k];
    }

    const found: Record<string, string> = {};
    if (!values.regNo!.trim() && !values.makeModel!.trim()) {
      found.vehicle = "Enter the registration number or make/model";
    }
    const parsed = dealBaseSchema.safeParse({
      ...payload,
      buyPrice: values.buyPrice,
      buyDate: values.buyDate,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        found[String(issue.path[issue.path.length - 1])] ??= issue.message;
      }
    }
    const sellerProblem = partyError(seller);
    if (sellerProblem) found.sellerClientId = sellerProblem;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    locked.current = true;
    setSaving(true);
    try {
      Object.assign(
        payload,
        await partyFields("seller", seller, initialSeller.current, setSeller),
      );
      await onSubmit(payload);
      // Stay locked on success: the page is navigating away, and another tap would save twice.
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        const fields: Record<string, string> = {};
        for (const [k, m] of Object.entries(err.fields))
          fields[k.replace(/^vehicle\./, "")] = m;
        setErrors(fields);
        const shown = new Set([...VEHICLE_KEYS, ...DEAL_KEYS, "vehicle", "sellerClientId"]);
        if (!Object.keys(fields).some((k) => shown.has(k))) setFormError(err.message);
      } else setFormError(err instanceof Error ? err.message : "Could not save. Try again.");
      locked.current = false;
      setSaving(false);
    }
  }

  const row = (f: FieldDef) => {
    const id = `d-${f.key}`;
    return (
      <div key={f.key}>
        <label htmlFor={id} className="label">
          {f.label}
        </label>
        <input
          id={id}
          value={values[f.key]}
          placeholder={f.placeholder}
          type={f.kind === "date" ? "date" : "text"}
          inputMode={f.kind === "money" ? "decimal" : f.kind === "int" ? "numeric" : undefined}
          autoComplete="off"
          aria-invalid={errors[f.key] ? true : undefined}
          onChange={(e) => set(f.key, e.target.value)}
          className="field"
        />
        {errors[f.key] && <p className="field-error">{errors[f.key]}</p>}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="page enter">
      <div className="card mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
        <div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{VEHICLE.map(row)}</div>
          {errors.vehicle && <p className="field-error">{errors.vehicle}</p>}
        </div>

        <div>
          <span className="label">Type</span>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={values.kind === t}
                onClick={() => set("kind", values.kind === t ? "" : t)}
                className="chip"
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <PartyField
          label="Bought from"
          side="seller"
          value={seller}
          onChange={setSeller}
          error={errors.sellerClientId}
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{MONEY.map(row)}</div>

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
          <div className="enter grid grid-cols-1 gap-5 sm:grid-cols-2">
            {MORE.map(row)}
            <div className="sm:col-span-2">
              <label htmlFor="d-notes" className="label">
                Notes
              </label>
              <textarea
                id="d-notes"
                rows={3}
                value={values.notes}
                placeholder="Condition, papers, anything worth remembering"
                onChange={(e) => set("notes", e.target.value)}
                className="field"
              />
            </div>
          </div>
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
