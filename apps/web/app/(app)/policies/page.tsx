"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AppHeader } from "../../../components/AppHeader";
import { Fab, HeaderAdd } from "../../../components/Fab";
import { FileText } from "../../../components/icons";
import { PolicyCard } from "../../../components/PolicyCard";
import {
  activeFilters,
  filterParams,
  NO_FILTERS,
  PolicyFilters,
  type PolicyFilterValue,
} from "../../../components/PolicyFilters";
import { SearchBox } from "../../../components/SearchBox";
import { Pagination, Table, TableSkeleton } from "../../../components/Table";
import { listPolicies, type PolicyDto } from "../../../lib/policiesApi";

const HEADERS = [
  { key: "client", label: "Client and vehicle" },
  { key: "insurer", label: "Insurer" },
  { key: "due", label: "Due" },
  { key: "premium", label: "Premium", align: "right" as const },
  { key: "status", label: "Status" },
  { key: "actions", label: "Contact", align: "right" as const },
];

export default function PoliciesPage() {
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<PolicyFilterValue>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [items, setItems] = useState<PolicyDto[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const ticket = ++latest.current; // ignore answers that arrive after a newer request
    setLoading(true);
    try {
      const res = await listPolicies({ q, page, pageSize, ...filterParams(filters) });
      if (ticket !== latest.current) return;
      setItems(res.items);
      setTotal(res.total);
      setError("");
    } catch (e) {
      if (ticket !== latest.current) return;
      setError((e as Error).message);
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [q, page, pageSize, filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const onSearch = useCallback((value: string) => {
    setQ(value);
    setPage(1);
  }, []);
  const goTo = (p: number) => {
    setPage(p);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const filtered = Boolean(q) || activeFilters(filters).length > 0;

  return (
    <>
      <AppHeader
        title="Policies"
        subtitle={
          items
            ? `${total} ${total === 1 ? "policy" : "policies"}${filtered ? " match" : ""}`
            : undefined
        }
        actions={<HeaderAdd href="/policies/new" label="Add policy" />}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="md:w-96 md:shrink-0">
            <SearchBox onChange={onSearch} placeholder="Search name, vehicle or policy no" />
          </div>
          <PolicyFilters
            value={filters}
            search={q}
            onChange={(f) => {
              setFilters(f);
              setPage(1);
            }}
          />
        </div>
      </AppHeader>

      <div ref={top} className="page scroll-mt-40">
        {error && (
          <div role="alert" className="alert-error mb-3">
            {error}{" "}
            <button type="button" onClick={() => load()} className="min-h-11 font-bold underline">
              Retry
            </button>
          </div>
        )}

        {!items && !error && <TableSkeleton />}

        {items && items.length === 0 && (
          <div className="enter card flex flex-col items-center px-6 py-14 text-center">
            <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
              <FileText size={30} aria-hidden />
            </span>
            <p className="font-bold text-ink">
              {filtered ? "No policies match." : "No policies yet."}
            </p>
            <p className="mt-1 text-sm text-muted">
              {filtered
                ? "Try fewer filters or a different search."
                : "Add your first one with the + button."}
            </p>
          </div>
        )}

        {items && items.length > 0 && (
          <Table
            label="Policies"
            layout="t-policies"
            headers={HEADERS}
            busy={loading}
            footer={
              <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                noun="policies"
                onPage={goTo}
                onPageSize={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
              />
            }
          >
            {items.map((p) => (
              <PolicyCard key={p.id} policy={p} />
            ))}
          </Table>
        )}
      </div>

      <Fab href="/policies/new" label="Add policy" />
    </>
  );
}
