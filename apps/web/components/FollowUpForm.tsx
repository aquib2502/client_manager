"use client";

import { useId, useState, type FormEvent } from "react";
import { addDays, followUpInputSchema, todayIso, type Outcome } from "@cm/shared";
import type { FollowUpPayload } from "../lib/policiesApi";
import { OUTCOME_LABELS, OUTCOME_ORDER } from "../lib/labels";

const SHORTCUTS = [
  { label: "Tomorrow", days: 1 },
  { label: "+3 days", days: 3 },
  { label: "+1 week", days: 7 },
] as const;

const chip = (active: boolean) =>
  `min-h-11 rounded-full px-4 text-sm font-semibold ${
    active ? "bg-navy text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"
  }`;

export function FollowUpForm({
  onSubmit,
  today = todayIso(),
}: {
  onSubmit: (payload: FollowUpPayload) => Promise<void>;
  today?: string;
}) {
  const uid = useId(); // several forms can be open on one page (Today), so ids must be unique
  const noteId = `${uid}-note`;
  const reminderId = `${uid}-reminder`;
  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const [reminder, setReminder] = useState("");
  const [error, setError] = useState("");
  const [reminderError, setReminderError] = useState("");
  const [saving, setSaving] = useState(false);

  const hasContent = note.trim() !== "" || outcome !== "" || reminder !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving || !hasContent) return;
    setError("");
    setReminderError("");
    const payload: FollowUpPayload = {};
    if (note.trim()) payload.note = note.trim();
    if (outcome) payload.outcome = outcome;
    if (reminder) payload.nextReminderDate = reminder;

    const checked = followUpInputSchema.safeParse({ date: today, ...payload });
    if (!checked.success) {
      const issue = checked.error.issues[0];
      if (issue?.path[0] === "nextReminderDate") setReminderError(issue.message);
      else setError(issue?.message ?? "Please check the follow-up");
      return;
    }

    setSaving(true);
    try {
      await onSubmit(payload);
      setNote("");
      setOutcome("");
      setReminder("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <h3 className="font-semibold">Add follow-up</h3>
      <div>
        <label htmlFor={noteId} className="mb-1 block text-sm font-medium">
          Note
        </label>
        <textarea
          id={noteId}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-xl border border-slate-300 p-3 text-base"
        />
      </div>

      <div>
        <span className="mb-1 block text-sm font-medium">What happened?</span>
        <div className="flex flex-wrap gap-2">
          {OUTCOME_ORDER.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={outcome === o}
              onClick={() => setOutcome(outcome === o ? "" : o)}
              className={chip(outcome === o)}
            >
              {OUTCOME_LABELS[o]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="mb-1 block text-sm font-medium">Remind me</span>
        <div className="flex flex-wrap gap-2">
          {SHORTCUTS.map((s) => {
            const day = addDays(today, s.days);
            return (
              <button
                key={s.label}
                type="button"
                aria-pressed={reminder === day}
                onClick={() => setReminder(reminder === day ? "" : day)}
                className={chip(reminder === day)}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        <label htmlFor={reminderId} className="mt-2 mb-1 block text-sm font-medium">
          Reminder date
        </label>
        <input
          id={reminderId}
          type="date"
          value={reminder}
          onChange={(e) => setReminder(e.target.value)}
          aria-invalid={reminderError ? true : undefined}
          className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
        />
        {reminderError && <p className="mt-1 text-sm text-rose-600">{reminderError}</p>}
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving || !hasContent}
        className="h-12 w-full rounded-xl bg-navy text-base font-semibold text-white disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save"}
      </button>
    </form>
  );
}
