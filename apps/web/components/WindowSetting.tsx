"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { getSettings, saveSettings } from "../lib/settingsApi";

const INVALID = "Enter a whole number from 0 to 365";

function parseDays(text: string): number | null {
  const t = text.trim();
  if (t === "" || ![...t].every((ch) => ch >= "0" && ch <= "9")) return null;
  const n = Number(t);
  return n <= 365 ? n : null;
}

export function WindowSetting() {
  const [value, setValue] = useState<string | null>(null); // null until loaded
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    getSettings()
      .then((s) => setValue(String(s.todayWindowDays)))
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current || value === null) return;
    setSaved(false);
    const days = parseDays(value);
    if (days === null) return setError(INVALID);
    setError("");
    busy.current = true;
    setSaving(true);
    try {
      await saveSettings({ todayWindowDays: days });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
        {loadError}
      </p>
    );
  }
  if (value === null) return <p className="text-sm text-slate-500">Loading settings...</p>;

  return (
    <form onSubmit={submit} noValidate className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Today screen</h2>
      <label htmlFor="window-days" className="block text-sm font-medium">
        Show policies due within (days)
      </label>
      <input
        id="window-days"
        value={value}
        inputMode="numeric"
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        aria-invalid={error ? true : undefined}
        className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
      />
      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      )}
      {saved && <p className="text-sm font-medium text-green-700">Saved</p>}
      <button
        type="submit"
        disabled={saving}
        className="h-12 w-full rounded-xl bg-navy text-base font-semibold text-white disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save"}
      </button>
    </form>
  );
}
