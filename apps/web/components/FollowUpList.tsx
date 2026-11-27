"use client";

import { BellRing, Trash2 } from "./icons";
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
    return (
      <p className="rounded-2xl border border-dashed border-line-strong py-6 text-center text-sm text-muted">
        No follow-ups yet.
      </p>
    );
  }
  return (
    <ol className="relative space-y-3 before:absolute before:top-3 before:bottom-3 before:left-[7px] before:w-px before:bg-line">
      {items.map((f) => (
        <li key={f.id} className="relative pl-7">
          <span
            aria-hidden
            className="absolute top-4 left-0 size-[15px] rounded-full border-[3px] border-canvas bg-accent"
          />
          <div className="card p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-ink">{formatDay(f.date)}</span>
              {f.outcome && (
                <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs leading-none font-bold text-muted ring-1 ring-line ring-inset">
                  {OUTCOME_LABELS[f.outcome]}
                </span>
              )}
            </div>
            {f.note && (
              <p className="mt-1.5 break-words whitespace-pre-wrap text-sm text-ink">{f.note}</p>
            )}
            <div className="mt-1 flex items-center justify-between gap-2">
              {f.nextReminderDate ? (
                <p className="inline-flex items-center gap-1 text-xs font-medium text-info">
                  <BellRing size={13} aria-hidden /> Next: {formatDay(f.nextReminderDate)}
                </p>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  if (arming === f.id) {
                    setArming(null);
                    onDelete(f.id);
                  } else setArming(f.id);
                }}
                className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-bold text-danger ${
                  arming === f.id ? "bg-danger-soft" : ""
                }`}
              >
                <Trash2 size={14} aria-hidden />
                {arming === f.id ? "Tap again to delete" : "Delete"}
              </button>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
