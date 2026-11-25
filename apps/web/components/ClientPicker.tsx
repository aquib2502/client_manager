"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listClients, type ClientDto } from "../lib/clientsApi";
import { SearchBox } from "./SearchBox";

export type PickedClient =
  | { kind: "existing"; id: string; name: string; mobile: string | null }
  | { kind: "new"; name: string; mobile: string };

const input =
  "h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900";

export function ClientPicker({
  value,
  onChange,
  error,
}: {
  value: PickedClient | null;
  onChange: (value: PickedClient | null) => void;
  error?: string;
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
        <span className="mb-1 block text-sm font-medium">Client</span>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white p-3">
          <span className="min-w-0 break-words font-semibold">
            {value.name}
            {value.kind === "new" && (
              <span className="font-normal text-slate-500"> (new client)</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="min-h-11 shrink-0 px-2 text-sm font-semibold text-navy"
          >
            Change
          </button>
        </div>
        {error && <p className="mt-1 text-sm text-rose-600">{error}</p>}
      </div>
    );
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium">Client</span>
      <SearchBox onChange={onSearch} placeholder="Search client name or phone" />
      {matches && matches.length === 0 && (
        <p className="mt-2 text-sm text-slate-500">No clients found.</p>
      )}
      {matches && matches.length > 0 && (
        <ul className="mt-2 space-y-1">
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() =>
                  onChange({ kind: "existing", id: c.id, name: c.name, mobile: c.mobile })
                }
                className="min-h-11 w-full rounded-xl bg-white p-3 text-left shadow-sm"
              >
                <span className="block break-words font-semibold">{c.name}</span>
                <span className="block text-sm text-slate-500">{c.mobile ?? "No phone"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!adding ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-2 min-h-11 text-sm font-semibold text-navy"
        >
          + New client
        </button>
      ) : (
        <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
          <div>
            <label htmlFor="new-client-name" className="mb-1 block text-sm font-medium">
              Name
            </label>
            <input
              id="new-client-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoComplete="off"
              className={input}
            />
            {nameError && <p className="mt-1 text-sm text-rose-600">{nameError}</p>}
          </div>
          <div>
            <label htmlFor="new-client-mobile" className="mb-1 block text-sm font-medium">
              Mobile
            </label>
            <input
              id="new-client-mobile"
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
            className="min-h-12 w-full rounded-xl bg-navy font-semibold text-white"
          >
            Use this client
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-sm text-rose-600">{error}</p>}
    </div>
  );
}
