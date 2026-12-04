"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listClients, type ClientDto } from "../lib/clientsApi";
import { Initials } from "./Initials";
import { SearchBox } from "./SearchBox";

export type PickedClient =
  | { kind: "existing"; id: string; name: string; mobile: string | null }
  | { kind: "new"; name: string; mobile: string };

const input = "field";

export function ClientPicker({
  value,
  onChange,
  error,
  label = "Client",
}: {
  value: PickedClient | null;
  onChange: (value: PickedClient | null) => void;
  error?: string;
  label?: string;
}) {
  const [term, setTerm] = useState("");
  const [matches, setMatches] = useState<ClientDto[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMobile, setNewMobile] = useState("");
  const [nameError, setNameError] = useState("");
  const latest = useRef(0);

  const onSearch = useCallback((t: string) => setTerm(t), []);

  useEffect(() => {
    if (!term) {
      setMatches(null);
      return;
    }
    const ticket = ++latest.current;
    listClients({ q: term })
      .then((res) => {
        if (ticket === latest.current) setMatches(res.items.slice(0, 5));
      })
      .catch(() => {
        if (ticket === latest.current) setMatches([]);
      });
  }, [term]);

  if (value) {
    return (
      <div>
        <span className="label">{label}</span>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent-soft p-2 pl-3">
          <span className="flex min-w-0 items-center gap-3">
            <Initials name={value.name} />
            <span className="min-w-0 break-words font-bold text-ink">
              {value.name}
              {value.kind === "new" && (
                <span className="font-normal text-muted"> (new client)</span>
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="btn btn-ghost min-h-11 shrink-0 px-3 text-sm"
          >
            Change
          </button>
        </div>
        {error && <p className="field-error">{error}</p>}
      </div>
    );
  }

  return (
    <div>
      <span className="label">{label}</span>
      <SearchBox onChange={onSearch} placeholder="Search client name or phone" />
      {matches && matches.length === 0 && (
        <p className="mt-2 text-sm text-muted">No clients found.</p>
      )}
      {matches && matches.length > 0 && (
        <ul className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">
          {matches.map((c) => (
            <li key={c.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() =>
                  onChange({ kind: "existing", id: c.id, name: c.name, mobile: c.mobile })
                }
                className="flex min-h-11 w-full items-center gap-3 p-2.5 text-left transition-colors hover:bg-surface-2"
              >
                <Initials name={c.name} />
                <span className="min-w-0">
                  <span className="block break-words font-bold text-ink">{c.name}</span>
                  <span className="block font-mono text-sm text-muted">
                    {c.mobile ?? "No phone"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!adding ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent-ink"
        >
          + New client
        </button>
      ) : (
        <div className="enter mt-3 grid grid-cols-1 gap-3 rounded-xl border border-line bg-surface-2 p-3 sm:grid-cols-2">
          <div>
            <label htmlFor="new-client-name" className="label">
              Name
            </label>
            <input
              id="new-client-name"
              placeholder="e.g. Rahul Sharma"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoComplete="off"
              className={input}
            />
            {nameError && <p className="field-error">{nameError}</p>}
          </div>
          <div>
            <label htmlFor="new-client-mobile" className="label">
              Mobile
            </label>
            <input
              id="new-client-mobile"
              placeholder="10 digit mobile number"
              value={newMobile}
              onChange={(e) => setNewMobile(e.target.value)}
              inputMode="tel"
              autoComplete="off"
              className={input}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              if (!newName.trim()) return setNameError("Enter a name");
              setNameError("");
              onChange({ kind: "new", name: newName.trim(), mobile: newMobile });
            }}
            className="btn btn-primary btn-lg w-full sm:col-span-2"
          >
            Use this client
          </button>
        </div>
      )}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
