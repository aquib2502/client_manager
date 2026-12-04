"use client";

import { useState } from "react";
import type { ExpenseDto } from "../lib/dealsApi";
import { formatDay } from "../lib/dueLabel";
import { formatMoney } from "../lib/format";
import { Trash2 } from "./icons";

export function ExpenseList({
  items,
  onDelete,
}: {
  items: ExpenseDto[];
  onDelete: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  if (items.length === 0) return <p className="text-sm text-muted">No expenses yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((e) => (
        <li key={e.id} className="flex items-center gap-3 py-2">
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-ink tabular-nums">{formatMoney(e.amount)}</span>
            <span className="block text-sm break-words text-muted">
              {[e.date && formatDay(e.date), e.category, e.note].filter(Boolean).join(" · ")}
            </span>
          </span>
          {confirming === e.id ? (
            <button
              type="button"
              aria-label="Confirm delete expense"
              onClick={() => {
                setConfirming(null);
                onDelete(e.id);
              }}
              className="btn btn-danger min-h-11 shrink-0 px-3 text-sm"
            >
              Delete?
            </button>
          ) : (
            <button
              type="button"
              aria-label="Delete expense"
              onClick={() => setConfirming(e.id)}
              className="btn-icon min-h-11 min-w-11 shrink-0"
            >
              <Trash2 size={18} aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
