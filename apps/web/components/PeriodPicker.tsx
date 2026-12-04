"use client";

import { daysBetween } from "@cm/shared";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { periodLabel, PRESETS, presetRange, type Period } from "../lib/period";
import { CalendarRange, Check, ChevronDown, X } from "./icons";

const MAX_DAYS = 366;

/**
 * Period selector for the dashboard: preset shortcuts plus a custom date range.
 * Phones get a bottom sheet; laptops a dropdown under the button.
 */
export function PeriodPicker({
  value,
  today,
  onChange,
}: {
  value: Period;
  today: string;
  onChange: (p: Period) => void;
}) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  const [anchor, setAnchor] = useState<CSSProperties>({});
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setFrom(value.from);
    setTo(value.to);
    const r = button.current?.getBoundingClientRect();
    if (r)
      setAnchor({
        "--px": `${Math.max(12, Math.min(r.right - 340, window.innerWidth - 352))}px`,
        "--py": `${r.bottom + 8}px`,
      } as CSSProperties);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // Runs when the panel opens: start from the current period.
  }, [open]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }
  function pick(p: Period) {
    onChange(p);
    close();
  }

  const customError = !from || !to
    ? "Pick both dates"
    : to < from
      ? "The end date is before the start date"
      : daysBetween(from, to) + 1 > MAX_DAYS
        ? "Pick a period of one year or less"
        : "";

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="btn min-h-11 border border-line-strong bg-surface px-3 text-sm text-ink hover:bg-surface-2"
      >
        <CalendarRange size={18} aria-hidden className="text-accent-ink" />
        <span className="max-w-[9.5rem] truncate sm:max-w-none">{periodLabel(value)}</span>
        <ChevronDown size={14} aria-hidden className="text-subtle" />
      </button>

      {open &&
        createPortal(
          <>
            <div
              aria-hidden
              onClick={close}
              className="fixed inset-0 z-[60] bg-[#1d1d3d]/40 [animation:fade-in_160ms_ease_both] sm:bg-transparent"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Choose a period"
              style={anchor}
              className="sheet fixed inset-x-0 bottom-0 z-[61] max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-surface pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-[var(--shadow-float)] sm:inset-x-auto sm:top-[var(--py)] sm:bottom-auto sm:left-[var(--px)] sm:w-[340px] sm:rounded-2xl sm:border sm:border-line sm:pb-3 sm:[animation-name:fade-in]"
            >
              <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-line-strong sm:hidden" />
              <div className="flex items-center justify-between px-5 pt-3 pb-2 sm:px-4">
                <h2 className="text-lg font-black text-ink">Period</h2>
                <button type="button" onClick={close} aria-label="Close" className="btn-icon -mr-2">
                  <X size={18} aria-hidden />
                </button>
              </div>

              <div role="radiogroup" aria-label="Shortcuts" className="grid grid-cols-2 gap-1.5 px-4 sm:px-3">
                {PRESETS.map((p) => {
                  const selected = value.key === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => pick(presetRange(p.key, today))}
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-left text-sm font-bold transition-colors ${selected ? "bg-primary text-on-primary" : "bg-surface-2 text-ink hover:bg-line"}`}
                    >
                      {p.label}
                      {selected && <Check size={15} aria-hidden />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 border-t border-line px-5 pt-4 sm:px-4">
                <p className="mb-2 text-sm font-bold text-ink">Custom dates</p>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block min-w-0">
                    <span className="label text-xs">From</span>
                    <input
                      type="date"
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                      className="field min-h-11 px-2 text-sm"
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="label text-xs">To</span>
                    <input
                      type="date"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      aria-invalid={customError && from && to ? true : undefined}
                      className="field min-h-11 px-2 text-sm"
                    />
                  </label>
                </div>
                {customError && from && to && <p className="field-error">{customError}</p>}
                <button
                  type="button"
                  disabled={Boolean(customError)}
                  onClick={() => pick({ key: "custom", from, to })}
                  className="btn btn-primary mt-3 min-h-11 w-full"
                >
                  Show these dates
                </button>
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
