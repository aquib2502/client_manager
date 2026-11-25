"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { clientInputSchema, mobileKey } from "@cm/shared";
import { ApiError, findDuplicates, type ClientPayload, type DuplicateHit } from "../lib/clientsApi";

type Field = keyof ClientPayload;
const OPTIONAL: Field[] = ["mobile", "altMobile", "email", "address", "notes"];
const MORE: Field[] = ["altMobile", "email", "address", "notes"];

const inputClass =
  "h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900";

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
      <label htmlFor={`f-${field}`} className="mb-1 block text-sm font-medium">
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
      {errors[field] && <p className="mt-1 text-sm text-rose-600">{errors[field]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4 p-4">
      {row("name", "Name", { autoFocus: !initial, autoComplete: "off" })}
      {row("mobile", "Mobile", { inputMode: "tel", autoComplete: "off", onBlur: checkDuplicates })}

      {duplicates.length > 0 && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          Possible duplicate:{" "}
          {duplicates.map((d, i) => (
            <span key={d.id}>
              {i > 0 && ", "}
              <Link href={`/clients/${d.id}`} className="font-semibold underline">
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
        className="flex min-h-11 items-center gap-1 text-sm font-semibold text-navy"
      >
        More details <ChevronDown size={18} aria-hidden className={showMore ? "rotate-180" : ""} />
      </button>

      {showMore && (
        <div className="space-y-4">
          {row("altMobile", "Alt mobile", { inputMode: "tel", autoComplete: "off" })}
          {row("email", "Email", { type: "email", inputMode: "email", autoComplete: "off" })}
          {row("address", "Address")}
          <div>
            <label htmlFor="f-notes" className="mb-1 block text-sm font-medium">
              Notes
            </label>
            <textarea
              id="f-notes"
              rows={3}
              value={values.notes}
              onChange={(e) => set("notes")(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900"
            />
            {errors.notes && <p className="mt-1 text-sm text-rose-600">{errors.notes}</p>}
          </div>
        </div>
      )}

      {formError && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="h-12 w-full rounded-xl bg-navy text-base font-semibold text-white disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save"}
      </button>
    </form>
  );
}
