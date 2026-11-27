"use client";

import type { CSSProperties, ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "./icons";

/**
 * A data table built on CSS grid with table roles. From `md` up it is a classic table with a
 * header row; on phones each row reflows into a compact two-line row (still a row, not a card).
 * Rows set their own `grid-area`s; the layout per breakpoint lives in globals.css (`.t-*`).
 */
export function Table({
  label,
  layout,
  headers,
  children,
  footer,
  busy,
}: {
  label: string;
  /** Row layout class from globals.css, e.g. "t-clients". */
  layout: string;
  headers: { key: string; label: string; align?: "right" | "center" }[];
  children: ReactNode;
  footer?: ReactNode;
  busy?: boolean;
}) {
  return (
    <div role="table" aria-label={label} aria-busy={busy || undefined} className={`card @container overflow-hidden ${layout}`}>
      <div role="rowgroup" className="hidden border-b-2 border-line bg-surface-2/70 @3xl:block">
        <div role="row" className="t-row t-head">
          {headers.map((h) => (
            <div
              key={h.key}
              role="columnheader"
              style={{ gridArea: h.key } as CSSProperties}
              className={`text-xs font-bold tracking-wide text-muted uppercase ${h.align === "right" ? "text-right" : h.align === "center" ? "text-center" : ""}`}
            >
              {h.label}
            </div>
          ))}
        </div>
      </div>
      <div role="rowgroup" className={`divide-y divide-line transition-opacity ${busy ? "opacity-55" : ""}`}>
        {children}
      </div>
      {footer && <div className="border-t border-line bg-surface-2/50 px-4 py-3">{footer}</div>}
    </div>
  );
}

/** Placeholder rows shaped like the real ones. */
export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="card overflow-hidden">
      <div className="hidden h-11 border-b-2 border-line bg-surface-2/70 md:block" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3.5 last:border-0">
          <div className="skeleton size-10 shrink-0 rounded-[10px] border-0" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 w-2/5 rounded border-0" />
            <div className="skeleton h-3 w-1/4 rounded border-0" />
          </div>
          <div className="skeleton hidden h-3.5 w-24 rounded border-0 md:block" />
          <div className="skeleton h-8 w-20 rounded-lg border-0" />
        </div>
      ))}
    </div>
  );
}

function pageList(page: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1]! > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

export const PAGE_SIZES = [10, 20, 50, 100] as const;

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  noun,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  onPageSize: (n: number) => void;
  noun: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn =
    "grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav aria-label="Pages" className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
      <p className="text-sm text-muted">
        Showing <b className="text-ink tabular-nums">{from}</b>–<b className="text-ink tabular-nums">{to}</b> of{" "}
        <b className="text-ink tabular-nums">{total}</b> {noun}
      </p>
      <div className="flex items-center gap-3">
        <label className="hidden items-center gap-2 text-sm text-muted sm:flex">
          Rows
          <select
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
            className="h-9 cursor-pointer rounded-lg border border-line-strong bg-surface px-2 text-sm font-bold text-ink"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            className={`${btn} text-ink hover:bg-surface-2`}
          >
            <ArrowLeft size={16} aria-hidden />
          </button>
          {pageList(page, pages).map((p, i) =>
            p === "gap" ? (
              <span key={`g${i}`} className="px-1 text-subtle">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === page ? "page" : undefined}
                onClick={() => onPage(p)}
                className={`${btn} tabular-nums ${p === page ? "bg-primary text-on-primary shadow-sm" : "text-ink hover:bg-surface-2"}`}
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
            className={`${btn} text-ink hover:bg-surface-2`}
          >
            <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </div>
    </nav>
  );
}

/** Round icon action used in table rows (Call, WhatsApp, ...). 44px tap target. */
export const rowAction =
  "relative z-[1] grid min-h-11 min-w-11 place-items-center rounded-xl transition-[transform,background-color] hover:-translate-y-0.5 active:scale-95";
