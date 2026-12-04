"use client";

import { ChevronDown } from "./icons";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { clientInputSchema, mobileKey } from "@cm/shared";
import { ApiError, findDuplicates, type ClientPayload, type DuplicateHit } from "../lib/clientsApi";

type Field = keyof ClientPayload;
const OPTIONAL: Field[] = ["mobile", "altMobile", "email", "address", "notes"];
const MORE: Field[] = ["altMobile", "email", "address", "notes"];

const inputClass = "field";

export function ClientForm({
  initial,
  selfId,
  onSubmit,
}: {
  initial?: Partial<ClientPayload>;
  /** Id of the client being edited, so it is not reported as its own duplicate. */
  selfId?: string;
  onSubmit: (values: ClientPayload) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<Field, string>>({
    name: initial?.name ?? "",
    mobile: initial?.mobile ?? "",
    altMobile: initial?.altMobile ?? "",
    email: initial?.email ?? "",
    address: initial?.address ?? "",
    notes: initial?.notes ?? "",
  });
  const [showMore, setShowMore] = useState(MORE.some((f) => Boolean(initial?.[f])));
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState("");
  const [duplicates, setDuplicates] = useState<DuplicateHit[]>([]);
  const [saving, setSaving] = useState(false);

  const set = (field: Field) => (value: string) => setValues((v) => ({ ...v, [field]: value }));

  async function checkDuplicates() {
    if (mobileKey(values.mobile).length < 7) return setDuplicates([]);
    try {
      const hits = await findDuplicates(values.mobile);
      setDuplicates(hits.filter((h) => h.id !== selfId));
    } catch {
      setDuplicates([]); // the hint is a nicety; never block saving on it
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError("");
    const parsed = clientInputSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as Field] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    // A field the user emptied is sent as "" so an edit can clear it on the server.
    const payload: ClientPayload = { ...parsed.data };
    for (const f of OPTIONAL) if (initial?.[f] && parsed.data[f] === undefined) payload[f] = "";

    setSaving(true);
    try {
      await onSubmit(payload);
      // Stay locked on success: the page is still navigating away, and another tap would save twice.
    } catch (err) {
      if (err instanceof ApiError && err.fields)
        setErrors(err.fields as Partial<Record<Field, string>>);
      else setFormError(err instanceof Error ? err.message : "Could not save. Try again.");
      setSaving(false);
    }
  }

  const row = (
    field: Field,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <div>
      <label htmlFor={`f-${field}`} className="label">
        {label}
      </label>
      <input
        id={`f-${field}`}
        value={values[field]}
        onChange={(e) => set(field)(e.target.value)}
        aria-invalid={errors[field] ? true : undefined}
        className={inputClass}
        {...props}
      />
      {errors[field] && <p className="field-error">{errors[field]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="page enter">
      <div className="card mx-auto max-w-2xl space-y-5 p-4 sm:p-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {row("name", "Name", { autoFocus: !initial, autoComplete: "off", placeholder: "e.g. Rahul Sharma" })}
        {row("mobile", "Mobile", {
          inputMode: "tel",
          autoComplete: "off",
          onBlur: checkDuplicates,
          placeholder: "10 digit mobile number",
        })}
      </div>

      {duplicates.length > 0 && (
        <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">
          Possible duplicate:{" "}
          {duplicates.map((d, i) => (
            <span key={d.id}>
              {i > 0 && ", "}
              <Link href={`/clients/${d.id}`} className="font-bold underline">
                {d.name}
              </Link>
            </span>
          ))}
          . You can still save.
        </p>
      )}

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
          {row("altMobile", "Alt mobile", {
            inputMode: "tel",
            autoComplete: "off",
            placeholder: "Another 10 digit number",
          })}
          {row("email", "Email", {
            type: "email",
            inputMode: "email",
            autoComplete: "off",
            placeholder: "name@example.com",
          })}
          {row("address", "Address", { placeholder: "Flat, street, area, city" })}
          <div className="sm:col-span-2">
            <label htmlFor="f-notes" className="label">
              Notes
            </label>
            <textarea
              id="f-notes"
              placeholder="Anything worth remembering about this client"
              rows={3}
              value={values.notes}
              onChange={(e) => set("notes")(e.target.value)}
              className="field"
            />
            {errors.notes && <p className="field-error">{errors.notes}</p>}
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
