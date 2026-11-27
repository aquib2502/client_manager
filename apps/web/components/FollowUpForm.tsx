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


export function FollowUpForm({
  onSubmit,
  today = todayIso(),
  embedded = false,
}: {
  onSubmit: (payload: FollowUpPayload) => Promise<void>;
  today?: string;
  /** Inside another card (Today list): drop the card frame. */
  embedded?: boolean;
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
    <form
      onSubmit={submit}
      noValidate
      className={
        embedded
          ? "space-y-4 rounded-xl border border-line bg-surface-2 p-3"
          : "card space-y-4 p-4 lg:p-5"
      }
    >
      <h3 className="text-base font-bold text-ink">Add follow-up</h3>
      <div>
        <label htmlFor={noteId} className="label">
          Note
        </label>
        <textarea
          id={noteId}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What did they say?"
          className="field"
        />
      </div>

      <div>
        <span className="label">What happened?</span>
        <div className="flex flex-wrap gap-2">
          {OUTCOME_ORDER.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={outcome === o}
              onClick={() => setOutcome(outcome === o ? "" : o)}
              className="chip"
            >
              {OUTCOME_LABELS[o]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="label">Remind me</span>
        <div className="flex flex-wrap gap-2">
          {SHORTCUTS.map((s) => {
            const day = addDays(today, s.days);
            return (
              <button
                key={s.label}
                type="button"
                aria-pressed={reminder === day}
                onClick={() => setReminder(reminder === day ? "" : day)}
                className="chip"
              >
                {s.label}
              </button>
            );
          })}
        </div>
        <label htmlFor={reminderId} className="label mt-3">
          Reminder date
        </label>
        <input
          id={reminderId}
          type="date"
          value={reminder}
          onChange={(e) => setReminder(e.target.value)}
          aria-invalid={reminderError ? true : undefined}
          className="field sm:max-w-xs"
        />
        {reminderError && <p className="field-error">{reminderError}</p>}
      </div>

      {error && (
        <p role="alert" className="alert-error">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving || !hasContent}
        className="btn btn-primary btn-lg w-full"
      >
        {saving ? "Saving..." : "Save"}
      </button>
    </form>
  );
}
