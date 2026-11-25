"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClientCard } from "../../../components/ClientCard";
import { Fab } from "../../../components/Fab";
import { SearchBox } from "../../../components/SearchBox";
import { listClients, type ClientDto } from "../../../lib/clientsApi";

export default function ClientsPage() {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ClientDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(async (term: string, pageNo: number) => {
    const ticket = ++latest.current; // ignore answers that arrive after a newer search
    setStatus("loading");
    try {
      const res = await listClients({ q: term, page: pageNo });
      if (ticket !== latest.current) return;
      setItems((prev) => (pageNo === 1 ? res.items : [...prev, ...res.items]));
      setTotal(res.total);
      setPage(pageNo);
      setStatus("ready");
    } catch (e) {
      if (ticket !== latest.current) return;
      setError((e as Error).message);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load(q, 1);
  }, [q, load]);

  const onSearch = useCallback((value: string) => setQ(value), []);

  return (
    <>
      <header className="bg-navy px-4 pt-4 pb-4 text-white">
        <h1 className="mb-3 text-xl font-bold">Clients</h1>
        <SearchBox onChange={onSearch} />
      </header>

      <div className="p-4">
        {status === "error" && (
          <div role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            {error}{" "}
            <button
              type="button"
              onClick={() => load(q, 1)}
              className="min-h-11 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {status === "loading" && items.length === 0 && (
          <div role="status" className="space-y-2" aria-label="Loading clients">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        )}

        {status === "ready" && items.length === 0 && (
          <p className="py-10 text-center text-slate-500">
            {q ? `No results for "${q}"` : "No clients yet. Tap + to add your first."}
          </p>
        )}

        {items.length > 0 && (
          <ul className="space-y-2">
            {items.map((c) => (
              <ClientCard key={c.id} client={c} />
            ))}
          </ul>
        )}

        {items.length > 0 && items.length < total && (
          <button
            type="button"
            disabled={status === "loading"}
            onClick={() => load(q, page + 1)}
            className="mt-3 min-h-12 w-full rounded-xl bg-white text-sm font-semibold text-navy disabled:opacity-60"
          >
            {status === "loading" ? "Loading..." : `Load more (${total - items.length} left)`}
          </button>
        )}
        <p className="mt-3 text-center text-xs text-slate-400">
          {total > 0 && `${Math.min(items.length, total)} of ${total}`}
        </p>
      </div>

      <Fab href="/clients/new" label="Add client" />
    </>
  );
}
