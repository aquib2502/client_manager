"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Fab } from "../../../components/Fab";
import { PolicyCard } from "../../../components/PolicyCard";
import { SearchBox } from "../../../components/SearchBox";
import { listPolicies, type PolicyDto } from "../../../lib/policiesApi";

const FILTERS = [
  { key: "all", label: "All", params: {} },
  { key: "overdue", label: "Overdue", params: { due: "overdue" } },
  { key: "soon", label: "Due soon", params: { due: "soon" } },
  { key: "follow_up", label: "Follow up", params: { status: "follow_up" } },
  { key: "promised", label: "Promised", params: { status: "promised" } },
  { key: "renewed", label: "Renewed", params: { status: "renewed" } },
  { key: "lost", label: "Lost", params: { status: "lost" } },
] as const;

export default function PoliciesPage() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [items, setItems] = useState<PolicyDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(async (term: string, key: string, pageNo: number) => {
    const ticket = ++latest.current; // ignore answers that arrive after a newer request
    setStatus("loading");
    try {
      const params = FILTERS.find((f) => f.key === key)?.params ?? {};
      const res = await listPolicies({ q: term, page: pageNo, ...params });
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
    void load(q, filter, 1);
  }, [q, filter, load]);

  const onSearch = useCallback((value: string) => setQ(value), []);

  return (
    <>
      <header className="bg-navy px-4 pt-4 pb-3 text-white">
        <h1 className="mb-3 text-xl font-bold">Policies</h1>
        <SearchBox onChange={onSearch} placeholder="Search name, vehicle or policy no" />
        <div
          className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Filter"
        >
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
                filter === f.key ? "bg-teal text-white" : "bg-white/15 text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <div className="p-4">
        {status === "error" && (
          <div role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            {error}{" "}
            <button
              type="button"
              onClick={() => load(q, filter, 1)}
              className="min-h-11 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {status === "loading" && items.length === 0 && (
          <div role="status" className="space-y-2" aria-label="Loading policies">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        )}

        {status === "ready" && items.length === 0 && (
          <p className="py-10 text-center text-slate-500">
            {q || filter !== "all"
              ? "No policies match."
              : "No policies yet. Tap + to add your first."}
          </p>
        )}

        {items.length > 0 && (
          <ul className="space-y-2">
            {items.map((p) => (
              <PolicyCard key={p.id} policy={p} />
            ))}
          </ul>
        )}

        {items.length > 0 && items.length < total && (
          <button
            type="button"
            disabled={status === "loading"}
            onClick={() => load(q, filter, page + 1)}
            className="mt-3 min-h-12 w-full rounded-xl bg-white text-sm font-semibold text-navy disabled:opacity-60"
          >
            {status === "loading" ? "Loading..." : `Load more (${total - items.length} left)`}
          </button>
        )}
        <p className="mt-3 text-center text-xs text-slate-400">
          {total > 0 && `${items.length} of ${total}`}
        </p>
      </div>

      <Fab href="/policies/new" label="Add policy" />
    </>
  );
}
