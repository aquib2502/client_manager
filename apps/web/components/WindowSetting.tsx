"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarRange } from "./icons";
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
      <p role="alert" className="alert-error">
        {loadError}
      </p>
    );
  }
  if (value === null) return <div className="skeleton h-48" aria-label="Loading settings" />;

  return (
    <form onSubmit={submit} noValidate className="card flex flex-col gap-3 p-4 sm:p-5">
      <span className="grid size-11 place-items-center rounded-xl bg-info-soft text-info">
        <CalendarRange size={22} aria-hidden />
      </span>
      <div>
        <h2 className="text-base font-bold text-ink">Today screen</h2>
        <p className="text-sm text-muted">How far ahead the Today list looks for renewals.</p>
      </div>
      <label htmlFor="window-days" className="label mb-0">
        Show policies due within (days)
      </label>
      <input
        id="window-days"
        placeholder="e.g. 30"
        value={value}
        inputMode="numeric"
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        aria-invalid={error ? true : undefined}
        className="field font-mono"
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {saved && <p className="text-sm font-medium text-ok">Saved</p>}
      <button
        type="submit"
        disabled={saving}
        className="btn btn-primary btn-lg mt-auto w-full"
      >
        {saving ? "Saving..." : "Save"}
      </button>
    </form>
  );
}
