"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listClients, type ClientListParams } from "../lib/clientsApi";
import { formatDay } from "../lib/dueLabel";
import { Filter, X } from "./icons";
import { Option, Row } from "./PolicyFilters";

export interface ClientFilterValue {
  phone: "" | "has" | "none";
  renewal: "" | "open" | "none";
  added: "" | "month" | "range";
  addedFrom: string;
  addedTo: string;
  sort: "" | "newest";
}

export const NO_CLIENT_FILTERS: ClientFilterValue = {
  phone: "",
  renewal: "",
  added: "",
  addedFrom: "",
  addedTo: "",
  sort: "",
};

const PHONE = [
  { key: "", label: "All" },
  { key: "has", label: "Has mobile" },
  { key: "none", label: "No mobile" },
] as const;
const RENEWAL = [
  { key: "", label: "All" },
  { key: "open", label: "Open renewal" },
  { key: "none", label: "No open renewal" },
] as const;
const ADDED = [
  { key: "", label: "Any time" },
  { key: "month", label: "This month" },
  { key: "range", label: "Pick dates" },
] as const;
const SORT = [
  { key: "", label: "Name A to Z" },
  { key: "newest", label: "Newest first" },
] as const;

const labelOf = (options: readonly { key: string; label: string }[], key: string) =>
  key ? (options.find((o) => o.key === key)?.label ?? "") : "";

/** API query params for a filter value. */
export function clientFilterParams(f: ClientFilterValue): Partial<ClientListParams> {
  const out: Partial<ClientListParams> = {};
  if (f.phone) out.phone = f.phone;
  if (f.renewal) out.renewal = f.renewal;
  if (f.added === "month") out.added = "month";
  if (f.added === "range") {
    if (f.addedFrom) out.addedFrom = f.addedFrom;
    if (f.addedTo) out.addedTo = f.addedTo;
  }
  if (f.sort) out.sort = f.sort;
  return out;
}

function addedText(f: ClientFilterValue): string {
  if (f.added === "month") return "Added this month";
  if (f.added !== "range" || (!f.addedFrom && !f.addedTo)) return "";
  if (f.addedFrom && f.addedTo) return `Added ${formatDay(f.addedFrom)} to ${formatDay(f.addedTo)}`;
  return f.addedFrom ? `Added from ${formatDay(f.addedFrom)}` : `Added until ${formatDay(f.addedTo)}`;
}

/** The filters in effect, each with a way to remove just that one. */
export function activeClientFilters(f: ClientFilterValue) {
  const list: { key: string; label: string; clear: Partial<ClientFilterValue> }[] = [];
  const phone = labelOf(PHONE, f.phone);
  if (phone) list.push({ key: "phone", label: phone, clear: { phone: "" } });
  const renewal = labelOf(RENEWAL, f.renewal);
  if (renewal) list.push({ key: "renewal", label: renewal, clear: { renewal: "" } });
  const added = addedText(f);
  if (added) {
    list.push({ key: "added", label: added, clear: { added: "", addedFrom: "", addedTo: "" } });
  }
  const sort = labelOf(SORT, f.sort);
  if (sort) list.push({ key: "sort", label: sort, clear: { sort: "" } });
  return list;
}

export function ClientFilters({
  value,
  onChange,
  search,
}: {
  value: ClientFilterValue;
  onChange: (next: ClientFilterValue) => void;
  /** Current search text, so the live result count matches what the table will show. */
  search?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [section, setSection] = useState<string | null>("phone");
  const [count, setCount] = useState<number | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const active = activeClientFilters(value);
  const draftActive = activeClientFilters(draft);
  const rangeError =
    draft.added === "range" && draft.addedFrom && draft.addedTo && draft.addedFrom > draft.addedTo;

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  // Live "Show N" for the current draft (debounced, one tiny request).
  useEffect(() => {
    if (!open || rangeError) return;
    let cancelled = false;
    const t = setTimeout(() => {
      listClients({ q: search, pageSize: 1, ...clientFilterParams(draft) })
        .then((r) => !cancelled && setCount(r.total))
        .catch(() => !cancelled && setCount(null));
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [open, draft, search, rangeError]);

  function apply() {
    const empty = draft.added === "range" && !draft.addedFrom && !draft.addedTo;
    onChange(empty ? { ...draft, added: "" } : draft);
    close();
  }
  const set = (patch: Partial<ClientFilterValue>) => {
    setCount(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const group = <K extends "phone" | "renewal" | "added" | "sort">(
    key: K,
    title: string,
    options: readonly { key: ClientFilterValue[K]; label: string }[],
    summary: string,
    extra?: React.ReactNode,
  ) => (
    <Row
      label={title}
      value={summary}
      open={section === key}
      onToggle={() => setSection((s) => (s === key ? null : key))}
    >
      <div role="radiogroup" aria-label={title} className="space-y-1">
        {options.map((o) => (
          <Option
            key={o.key || "any"}
            selected={draft[key] === o.key}
            onSelect={() => set({ [key]: o.key } as Partial<ClientFilterValue>)}
          >
            {o.label}
          </Option>
        ))}
      </div>
      {extra}
    </Row>
  );

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <button
        ref={button}
        type="button"
        onClick={() => {
          setDraft(value);
          setCount(null);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className={`btn min-h-12 border ${active.length > 0 ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface text-ink hover:bg-surface-2"}`}
      >
        <Filter size={19} aria-hidden /> Filters
        {active.length > 0 && (
          <span className="grid size-5 place-items-center rounded-full bg-accent text-xs font-black text-ink">
            {active.length}
          </span>
        )}
      </button>

      {active.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={() => onChange({ ...value, ...a.clear })}
          aria-label={`Remove filter ${a.label}`}
          className="group inline-flex min-h-9 items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft py-1 pr-2 pl-3 text-sm font-bold text-accent-ink transition-colors hover:bg-accent/25 [animation:fade-in_200ms_ease_both]"
        >
          {a.label}
          <X size={13} aria-hidden className="transition-transform group-hover:rotate-90" />
        </button>
      ))}

      {open &&
        createPortal(
          <>
            <div
              aria-hidden
              onClick={close}
              className="fixed inset-0 z-[60] bg-[#1d1d3d]/45 backdrop-blur-[2px] [animation:fade-in_180ms_ease_both]"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Filter clients"
              className="sheet fixed inset-x-0 bottom-0 z-[61] flex max-h-[90dvh] flex-col rounded-t-3xl bg-surface shadow-[var(--shadow-float)] sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[440px] sm:rounded-none sm:rounded-l-3xl"
            >
              <div
                aria-hidden
                className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-line-strong sm:hidden"
              />
              <div className="flex shrink-0 items-center justify-between px-5 pt-3 pb-3 sm:pt-6">
                <h2 className="text-xl font-black text-ink">Filters</h2>
                <button type="button" onClick={close} aria-label="Close filters" className="btn-icon -mr-2">
                  <X size={20} aria-hidden />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line">
                {group("phone", "Phone", PHONE, labelOf(PHONE, draft.phone))}
                {group("renewal", "Renewal", RENEWAL, labelOf(RENEWAL, draft.renewal))}
                {group(
                  "added",
                  "Added",
                  ADDED,
                  labelOf(ADDED, draft.added),
                  draft.added === "range" && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="label">From</span>
                        <input
                          type="date"
                          value={draft.addedFrom}
                          onChange={(e) => set({ addedFrom: e.target.value })}
                          className="field"
                        />
                      </label>
                      <label className="block">
                        <span className="label">To</span>
                        <input
                          type="date"
                          value={draft.addedTo}
                          onChange={(e) => set({ addedTo: e.target.value })}
                          aria-invalid={rangeError ? true : undefined}
                          className="field"
                        />
                      </label>
                      {rangeError && (
                        <p className="field-error col-span-2 mt-0">
                          The end date is before the start date.
                        </p>
                      )}
                    </div>
                  ),
                )}
                {group("sort", "Sort", SORT, labelOf(SORT, draft.sort))}
              </div>

              <div className="flex shrink-0 gap-3 border-t border-line px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
                <button
                  type="button"
                  onClick={() => set(NO_CLIENT_FILTERS)}
                  disabled={draftActive.length === 0}
                  className="btn btn-ghost btn-lg flex-1"
                >
                  Clear all{draftActive.length > 0 ? ` (${draftActive.length})` : ""}
                </button>
                <button
                  type="button"
                  disabled={Boolean(rangeError) || count === 0}
                  onClick={apply}
                  className="btn btn-primary btn-lg flex-[1.4]"
                >
                  {count === null ? "Show results" : count === 0 ? "No matches" : `Show ${count}`}
                </button>
              </div>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
