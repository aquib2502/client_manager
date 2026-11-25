"use client";

import { useState } from "react";
import type { FollowUpDto } from "../lib/policiesApi";
import { formatDay } from "../lib/dueLabel";
import { OUTCOME_LABELS } from "../lib/labels";

export function FollowUpList({
  items,
  onDelete,
}: {
  items: FollowUpDto[];
  onDelete: (id: string) => void;
}) {
  const [arming, setArming] = useState<string | null>(null);

  if (items.length === 0) {
    return <p className="py-4 text-center text-sm text-slate-500">No follow-ups yet.</p>;
  }
  return (
    <ol className="space-y-2">
      {items.map((f) => (
        <li key={f.id} className="rounded-xl bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{formatDay(f.date)}</span>
            {f.outcome && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {OUTCOME_LABELS[f.outcome]}
              </span>
            )}
          </div>
          {f.note && <p className="mt-1 break-words whitespace-pre-wrap text-sm">{f.note}</p>}
          {f.nextReminderDate && (
            <p className="mt-1 text-xs text-slate-500">Next: {formatDay(f.nextReminderDate)}</p>
          )}
          <button
            type="button"
            onClick={() => {
              if (arming === f.id) {
                setArming(null);
                onDelete(f.id);
              } else setArming(f.id);
            }}
            className="mt-1 min-h-11 text-xs font-semibold text-rose-600"
          >
            {arming === f.id ? "Tap again to delete" : "Delete"}
          </button>
        </li>
      ))}
    </ol>
  );
}
