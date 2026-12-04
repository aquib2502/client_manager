"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AppHeader } from "../../../components/AppHeader";
import { DealCard } from "../../../components/DealCard";
import { DealSummary } from "../../../components/DealSummary";
import { Fab, HeaderAdd } from "../../../components/Fab";
import { Car } from "../../../components/icons";
import { SearchBox } from "../../../components/SearchBox";
import { getDealSummary, listDeals, type DealDto, type DealSummaryDto } from "../../../lib/dealsApi";

const FILTERS = [
  { value: "", label: "All" },
  { value: "in_stock", label: "In stock" },
  { value: "sold", label: "Sold" },
];

export default function DealsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<DealDto[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<DealSummaryDto | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++latest.current; // ignore answers that arrive after a newer search
    setLoading(true);
    try {
      const res = await listDeals({ q, status, page });
      if (ticket !== latest.current) return;
      setItems((before) => (page === 1 || !before ? res.items : [...before, ...res.items]));
      setTotal(res.total);
      setError("");
    } catch (e) {
      if (ticket === latest.current) setError((e as Error).message);
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [q, status, page]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    getDealSummary()
      .then(setSummary)
      .catch(() => setSummaryFailed(true));
  }, []);

  const onSearch = useCallback((value: string) => {
    setQ(value);
    setPage(1);
  }, []);

  const filtered = Boolean(q || status);

  return (
    <>
      <AppHeader
        title="Deals"
        subtitle={items ? `${total} ${total === 1 ? "deal" : "deals"}${filtered ? " match" : ""}` : undefined}
        actions={<HeaderAdd href="/deals/new" label="Add deal" />}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="md:w-96 md:shrink-0">
            <SearchBox onChange={onSearch} placeholder="Search vehicle or name" />
          </div>
          <div className="flex gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={status === f.value}
                onClick={() => {
                  setStatus(f.value);
                  setPage(1);
                }}
                className="chip"
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </AppHeader>

      <div className="page space-y-6">
        <DealSummary summary={summary} failed={summaryFailed} />

        {error && (
          <div role="alert" className="alert-error">
            {error}{" "}
            <button type="button" onClick={() => load()} className="min-h-11 font-bold underline">
              Retry
            </button>
          </div>
        )}

        {!items && !error && (
          <div role="status" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">Loading...</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-36" />
            ))}
          </div>
        )}

        {items && items.length === 0 && (
          <div className="enter card flex flex-col items-center px-6 py-14 text-center">
            <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
              <Car size={30} aria-hidden />
            </span>
            <p className="font-bold text-ink">{filtered ? "No deals match." : "No deals yet."}</p>
            <p className="mt-1 text-sm text-muted">
              {filtered ? "Try a different search or filter." : "Add your first car or bike with the + button."}
            </p>
          </div>
        )}

        {items && items.length > 0 && (
          <div className="enter grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((d) => (
              <DealCard key={d.id} deal={d} />
            ))}
          </div>
        )}

        {items && items.length < total && (
          <button
            type="button"
            disabled={loading}
            onClick={() => setPage((p) => p + 1)}
            className="btn btn-ghost btn-lg w-full"
          >
            {loading ? "Loading..." : "Load more"}
          </button>
        )}
      </div>

      <Fab href="/deals/new" label="Add deal" />
    </>
  );
}
