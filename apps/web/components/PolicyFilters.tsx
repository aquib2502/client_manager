"use client";

import type { RenewalStatus } from "@cm/shared";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatDay } from "../lib/dueLabel";
import { formatRupees, formatRupeesShort } from "../lib/format";
import { listPolicies, type PolicyListParams } from "../lib/policiesApi";
import { getFacets, type Facets } from "../lib/statsApi";
import { Check, ChevronDown, Filter, Search, X } from "./icons";
import { STATUS_LABELS } from "./StatusBadge";

export type DueFilter = "" | "overdue" | "soon" | "range";
export interface PolicyFilterValue {
  due: DueFilter;
  status: "" | RenewalStatus;
  insurer: string;
  dueFrom: string;
  dueTo: string;
  premiumMin: number | null;
  premiumMax: number | null;
}

export const NO_FILTERS: PolicyFilterValue = {
  due: "",
  status: "",
  insurer: "",
  dueFrom: "",
  dueTo: "",
  premiumMin: null,
  premiumMax: null,
};

const DUE_OPTIONS: { key: DueFilter; label: string }[] = [
  { key: "", label: "Any time" },
  { key: "overdue", label: "Overdue" },
  { key: "soon", label: "Due soon" },
  { key: "range", label: "Pick dates" },
];
const STATUSES: ("" | RenewalStatus)[] = ["", "follow_up", "promised", "renewed", "lost", "other"];
const NO_FACETS: Facets = { insurers: [], premium: { min: 0, max: 0, buckets: [] } };

/** API query params for a filter value. */
export function filterParams(f: PolicyFilterValue): Partial<PolicyListParams> {
  const out: Partial<PolicyListParams> = {};
  if (f.due === "overdue" || f.due === "soon") out.due = f.due;
  if (f.due === "range") {
    if (f.dueFrom) out.dueFrom = f.dueFrom;
    if (f.dueTo) out.dueTo = f.dueTo;
  }
  if (f.status) out.status = f.status;
  if (f.insurer.trim()) out.insurer = f.insurer.trim();
  if (f.premiumMin !== null) out.premiumMin = f.premiumMin;
  if (f.premiumMax !== null) out.premiumMax = f.premiumMax;
  return out;
}

function dueText(f: PolicyFilterValue): string {
  if (f.due === "overdue") return "Overdue";
  if (f.due === "soon") return "Due soon";
  if (f.due === "range" && (f.dueFrom || f.dueTo)) {
    if (f.dueFrom && f.dueTo) return `${formatDay(f.dueFrom)} to ${formatDay(f.dueTo)}`;
    return f.dueFrom ? `From ${formatDay(f.dueFrom)}` : `Until ${formatDay(f.dueTo)}`;
  }
  return "";
}

function premiumText(f: PolicyFilterValue): string {
  if (f.premiumMin === null && f.premiumMax === null) return "";
  if (f.premiumMin !== null && f.premiumMax !== null)
    return `${formatRupeesShort(f.premiumMin)} to ${formatRupeesShort(f.premiumMax)}`;
  return f.premiumMin !== null
    ? `${formatRupeesShort(f.premiumMin)} and up`
    : `Up to ${formatRupeesShort(f.premiumMax!)}`;
}

/** The filters in effect, each with a way to remove just that one. */
export function activeFilters(f: PolicyFilterValue) {
  const list: { key: string; label: string; clear: Partial<PolicyFilterValue> }[] = [];
  const due = dueText(f);
  if (due) list.push({ key: "due", label: due, clear: { due: "", dueFrom: "", dueTo: "" } });
  if (f.status) list.push({ key: "status", label: STATUS_LABELS[f.status], clear: { status: "" } });
  if (f.insurer.trim())
    list.push({ key: "insurer", label: f.insurer.trim(), clear: { insurer: "" } });
  const premium = premiumText(f);
  if (premium)
    list.push({ key: "premium", label: premium, clear: { premiumMin: null, premiumMax: null } });
  return list;
}

/** A row of the sheet: label, current value, and options that open under it. */
export function Row({
  label,
  value,
  open,
  onToggle,
  children,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-line">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 px-5 text-left transition-colors hover:bg-surface-2"
      >
        <span className="flex-1 font-bold text-ink">{label}</span>
        <span className={`truncate text-sm ${value ? "font-bold text-accent-ink" : "text-subtle"}`}>
          {value || "Any"}
        </span>
        <ChevronDown
          size={16}
          aria-hidden
          className={`shrink-0 text-subtle transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="px-5 pb-4 [animation:fade-in_180ms_ease_both]">{children}</div>}
    </div>
  );
}

/** A selectable option line with a check mark. */
export function Option({
  selected,
  onSelect,
  children,
  count,
}: {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors ${selected ? "bg-primary text-on-primary" : "text-ink hover:bg-surface-2"}`}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count !== undefined && (
        <span className={`text-xs tabular-nums ${selected ? "text-white/70" : "text-subtle"}`}>
          {count}
        </span>
      )}
      <Check size={16} aria-hidden className={selected ? "opacity-100" : "opacity-0"} />
    </button>
  );
}

/** Histogram of premiums with a two-handle range slider on top. */
function PremiumRange({
  facets,
  min,
  max,
  onChange,
}: {
  facets: Facets["premium"];
  min: number | null;
  max: number | null;
  onChange: (min: number | null, max: number | null) => void;
}) {
  const lo = facets.min;
  const hi = facets.max;
  const span = Math.max(1, hi - lo);
  const step = span > 100000 ? 500 : span > 10000 ? 100 : 10;
  const a = min ?? lo;
  const b = max ?? hi;
  const peak = Math.max(1, ...facets.buckets);
  const n = facets.buckets.length;
  const inRange = (i: number) => {
    const start = lo + (span * i) / n;
    const end = lo + (span * (i + 1)) / n;
    return end >= a && start <= b;
  };
  const set = (x: number, y: number) => onChange(x <= lo ? null : x, y >= hi ? null : y);

  return (
    <div>
      <div className="flex h-16 items-end gap-[2px] px-1" aria-hidden>
        {facets.buckets.map((c, i) => (
          <span
            key={i}
            className={`flex-1 rounded-t-[3px] transition-colors duration-150 ${inRange(i) ? "bg-accent" : "bg-line"}`}
            style={{ height: `${c === 0 ? 3 : 10 + (c / peak) * 90}%` }}
          />
        ))}
      </div>
      <div className="range-dual relative -mt-1 h-6">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
        <div
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary"
          style={{ left: `${((a - lo) / span) * 100}%`, right: `${100 - ((b - lo) / span) * 100}%` }}
        />
        <input
          type="range"
          aria-label="Minimum premium"
          min={lo}
          max={hi}
          step={step}
          value={a}
          onChange={(e) => set(Math.min(Number(e.target.value), b), b)}
        />
        <input
          type="range"
          aria-label="Maximum premium"
          min={lo}
          max={hi}
          step={step}
          value={b}
          onChange={(e) => set(a, Math.max(Number(e.target.value), a))}
        />
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <label className="relative block">
          <span className="sr-only">Minimum premium in rupees</span>
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-subtle">
            ₹
          </span>
          <input
            inputMode="numeric"
            value={Math.round(a)}
            onChange={(e) => {
              const v = Number(e.target.value.replace(/[^0-9]/g, ""));
              set(Math.min(Math.max(v, lo), b), b);
            }}
            className="field min-h-11 pl-7 text-sm tabular-nums"
          />
        </label>
        <span className="text-subtle">-</span>
        <label className="relative block">
          <span className="sr-only">Maximum premium in rupees</span>
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-subtle">
            ₹
          </span>
          <input
            inputMode="numeric"
            value={Math.round(b)}
            onChange={(e) => {
              const v = Number(e.target.value.replace(/[^0-9]/g, ""));
              set(a, Math.max(Math.min(v, hi), a));
            }}
            className="field min-h-11 pl-7 text-sm tabular-nums"
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-subtle">
        Your policies range from {formatRupees(lo)} to {formatRupees(hi)}.
      </p>
    </div>
  );
}

export function PolicyFilters({
  value,
  onChange,
  search,
}: {
  value: PolicyFilterValue;
  onChange: (next: PolicyFilterValue) => void;
  /** Current search text, so the live result count matches what the table will show. */
  search?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [section, setSection] = useState<string | null>("due");
  const [facets, setFacets] = useState<Facets | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [insurerQuery, setInsurerQuery] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const active = activeFilters(value);
  const draftActive = activeFilters(draft);
  const rangeError =
    draft.due === "range" && draft.dueFrom && draft.dueTo && draft.dueFrom > draft.dueTo;

  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setInsurerQuery("");
    if (!facets)
      getFacets()
        .then(setFacets)
        .catch(() => setFacets(NO_FACETS));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
    // Runs when the panel opens: snapshot the applied filters into the draft.
  }, [open]);

  // Live "Show N": count what the current draft would return (debounced, one tiny request).
  useEffect(() => {
    if (!open || rangeError) return;
    let cancelled = false;
    const t = setTimeout(() => {
      listPolicies({ q: search, pageSize: 1, ...filterParams(draft) })
        .then((r) => {
          if (!cancelled) setCount(r.total);
        })
        .catch(() => {
          if (!cancelled) setCount(null);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [open, draft, search, rangeError]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }
  function apply(next: PolicyFilterValue) {
    if (next.due === "range" && !next.dueFrom && !next.dueTo) next = { ...next, due: "" };
    onChange(next);
    close();
  }
  const set = (patch: Partial<PolicyFilterValue>) => setDraft((d) => ({ ...d, ...patch }));
  const toggle = (key: string) => setSection((s) => (s === key ? null : key));

  const insurers = useMemo(() => {
    const all = facets?.insurers ?? [];
    const q = insurerQuery.trim().toLowerCase();
    return q ? all.filter((i) => i.name.toLowerCase().includes(q)) : all;
  }, [facets, insurerQuery]);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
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
              aria-label="Filter policies"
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
                <Row
                  label="Due date"
                  value={dueText(draft)}
                  open={section === "due"}
                  onToggle={() => toggle("due")}
                >
                  <div role="radiogroup" aria-label="Due date" className="space-y-1">
                    {DUE_OPTIONS.map((o) => (
                      <Option
                        key={o.key || "any"}
                        selected={draft.due === o.key}
                        onSelect={() => set({ due: o.key })}
                      >
                        {o.label}
                      </Option>
                    ))}
                  </div>
                  {draft.due === "range" && (
                    <div className="mt-3 grid grid-cols-2 gap-3 [animation:fade-in_200ms_ease_both]">
                      <label className="block">
                        <span className="label">From</span>
                        <input
                          type="date"
                          value={draft.dueFrom}
                          onChange={(e) => set({ dueFrom: e.target.value })}
                          className="field"
                        />
                      </label>
                      <label className="block">
                        <span className="label">To</span>
                        <input
                          type="date"
                          value={draft.dueTo}
                          onChange={(e) => set({ dueTo: e.target.value })}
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
                  )}
                </Row>

                <Row
                  label="Renewal status"
                  value={draft.status ? STATUS_LABELS[draft.status] : ""}
                  open={section === "status"}
                  onToggle={() => toggle("status")}
                >
                  <div role="radiogroup" aria-label="Renewal status" className="space-y-1">
                    {STATUSES.map((s) => (
                      <Option
                        key={s || "any"}
                        selected={draft.status === s}
                        onSelect={() => set({ status: s })}
                      >
                        {s ? STATUS_LABELS[s] : "Any status"}
                      </Option>
                    ))}
                  </div>
                </Row>

                <Row
                  label="Insurer"
                  value={draft.insurer}
                  open={section === "insurer"}
                  onToggle={() => toggle("insurer")}
                >
                  {!facets ? (
                    <div className="space-y-2">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="skeleton h-10 rounded-lg border-0" />
                      ))}
                    </div>
                  ) : (
                    <>
                      {facets.insurers.length > 6 && (
                        <label className="relative mb-2 block">
                          <span className="sr-only">Find an insurer</span>
                          <Search
                            size={16}
                            aria-hidden
                            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-subtle"
                          />
                          <input
                            value={insurerQuery}
                            onChange={(e) => setInsurerQuery(e.target.value)}
                            placeholder="Find an insurer"
                            className="field min-h-11 pl-9 text-sm"
                          />
                        </label>
                      )}
                      <div
                        role="radiogroup"
                        aria-label="Insurer"
                        className="max-h-64 space-y-1 overflow-y-auto"
                      >
                        <Option selected={!draft.insurer} onSelect={() => set({ insurer: "" })}>
                          Any insurer
                        </Option>
                        {insurers.map((i) => (
                          <Option
                            key={i.name}
                            selected={draft.insurer === i.name}
                            onSelect={() => set({ insurer: i.name })}
                            count={i.count}
                          >
                            {i.name}
                          </Option>
                        ))}
                        {insurers.length === 0 && (
                          <p className="px-3 py-2 text-sm text-subtle">No insurer matches.</p>
                        )}
                      </div>
                    </>
                  )}
                </Row>

                <div className="px-5 py-5">
                  <div className="mb-3 flex items-baseline justify-between">
                    <h3 className="font-bold text-ink">Gross premium</h3>
                    <span className="text-sm font-bold text-accent-ink">{premiumText(draft)}</span>
                  </div>
                  {!facets ? (
                    <div className="skeleton h-24 rounded-lg border-0" />
                  ) : facets.premium.buckets.length === 0 ? (
                    <p className="text-sm text-subtle">No premiums recorded yet.</p>
                  ) : (
                    <PremiumRange
                      facets={facets.premium}
                      min={draft.premiumMin}
                      max={draft.premiumMax}
                      onChange={(premiumMin, premiumMax) => set({ premiumMin, premiumMax })}
                    />
                  )}
                </div>
              </div>

              <div className="flex shrink-0 gap-3 border-t border-line px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
                <button
                  type="button"
                  onClick={() => setDraft(NO_FILTERS)}
                  disabled={draftActive.length === 0}
                  className="btn btn-ghost btn-lg flex-1"
                >
                  Clear all{draftActive.length > 0 ? ` (${draftActive.length})` : ""}
                </button>
                <button
                  type="button"
                  disabled={Boolean(rangeError) || count === 0}
                  onClick={() => apply(draft)}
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
