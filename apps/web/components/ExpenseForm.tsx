"use client";

import { useRef, useState, type FormEvent } from "react";
import { EXPENSE_CATEGORIES, expenseInputSchema, todayIso } from "@cm/shared";
import type { ExpensePayload } from "../lib/dealsApi";

export function ExpenseForm({ onAdd }: { onAdd: (payload: ExpensePayload) => Promise<void> }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => todayIso());
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (locked.current) return;
    const payload = { amount, date, category, note };
    if (!amount.trim()) return setError("Enter an amount");
    const parsed = expenseInputSchema.safeParse(payload);
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    setError("");
    locked.current = true;
    setSaving(true);
    try {
      await onAdd(payload);
      setAmount("");
      setCategory("");
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Try again.");
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="New expense" className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="expense-amount" className="label">
            Amount
          </label>
          <input
            id="expense-amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Rupees spent"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="expense-date" className="label">
            Date
          </label>
          <input
            id="expense-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="field"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {EXPENSE_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(category === c ? "" : c)}
            className="chip"
          >
            {c}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="expense-note" className="label">
          Note
        </label>
        <input
          id="expense-note"
          autoComplete="off"
          placeholder="e.g. New clutch plate"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="field"
        />
      </div>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className="btn btn-accent btn-lg w-full">
        {saving ? "Adding..." : "Add expense"}
      </button>
    </form>
  );
}
