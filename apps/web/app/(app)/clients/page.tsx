"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppHeader } from "../../../components/AppHeader";
import { BarChart, Gauge, Sparkline } from "../../../components/Charts";
import { ClientCard } from "../../../components/ClientCard";
import {
  activeClientFilters,
  clientFilterParams,
  ClientFilters,
  NO_CLIENT_FILTERS,
  type ClientFilterValue,
} from "../../../components/ClientFilters";
import { Fab, HeaderAdd } from "../../../components/Fab";
import { Users } from "../../../components/icons";
import { SearchBox } from "../../../components/SearchBox";
import { Pagination, Table, TableSkeleton } from "../../../components/Table";
import { listClients, type ClientDto } from "../../../lib/clientsApi";
import { monthLabel } from "../../../lib/format";
import { getStats, type Stats } from "../../../lib/statsApi";

const HEADERS = [
  { key: "client", label: "Client" },
  { key: "email", label: "Email" },
  { key: "policies", label: "Policies" },
  { key: "added", label: "Added" },
  { key: "actions", label: "Contact", align: "right" as const },
];

function Tile({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`card flex flex-col p-4 sm:p-5 ${className}`}>
      <h2 className="text-sm font-bold text-muted">{title}</h2>
      <div className="mt-2 flex-1">{children}</div>
    </section>
  );
}

function ClientStats({ stats }: { stats: Stats | null }) {
  if (!stats) {
    return (
      <div aria-hidden className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-40" />
        ))}
      </div>
    );
  }
  const { clients } = stats;
  const months = clients.newByMonth;
  const thisMonth = months[months.length - 1]?.count ?? 0;
  const share = (n: number) => (clients.total > 0 ? n / clients.total : 0);
  return (
    <div className="enter grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Tile title="Total clients">
        <p className="text-4xl font-black text-ink tabular-nums">{clients.total}</p>
        <p className="text-sm text-muted">
          <span className={`font-bold ${thisMonth > 0 ? "text-ok" : "text-subtle"}`}>+{thisMonth}</span> this
          month
        </p>
        <div className="mt-3">
          <Sparkline values={months.map((m) => m.count)} />
        </div>
      </Tile>
      <Tile title="Reachable by phone">
        <div className="flex items-center gap-4">
          <Gauge value={share(clients.withMobile)} label="have mobile" color="var(--c-chart-green)" size={104} />
          <p className="text-sm text-muted">
            <b className="block text-2xl font-black text-ink tabular-nums">{clients.withMobile}</b>
            clients you can call or WhatsApp
          </p>
        </div>
      </Tile>
      <Tile title="With an open renewal">
        <div className="flex items-center gap-4">
          <Gauge value={share(clients.withOpenPolicies)} label="active" size={104} />
          <p className="text-sm text-muted">
            <b className="block text-2xl font-black text-ink tabular-nums">{clients.withOpenPolicies}</b>
            clients with a policy to follow up or promised
          </p>
        </div>
      </Tile>
      <Tile title="New clients by month">
        <BarChart
          height={150}
          highlight={months.length - 1}
          data={months.map((m) => ({
            label: monthLabel(m.month),
            note: monthLabel(m.month, true),
            value: m.count,
          }))}
          format={(v) => `${v} new`}
        />
      </Tile>
    </div>
  );
}

export default function ClientsPage() {
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<ClientFilterValue>(NO_CLIENT_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [items, setItems] = useState<ClientDto[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const latest = useRef(0);
  const table = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const ticket = ++latest.current; // ignore answers that arrive after a newer search
    setLoading(true);
    try {
      const res = await listClients({ q, page, pageSize, ...clientFilterParams(filters) });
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
  useEffect(() => {
    getStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  const onSearch = useCallback((value: string) => {
    setQ(value);
    setPage(1);
  }, []);
  const goTo = (p: number) => {
    setPage(p);
    table.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  // Sorting changes the order only, so it does not count as narrowing the list.
  const filtered = Boolean(q) || activeClientFilters(filters).some((f) => f.key !== "sort");

  return (
    <>
      <AppHeader
        title="Clients"
        subtitle={items ? `${total} ${total === 1 ? "client" : "clients"}${filtered ? " match" : ""}` : undefined}
        actions={<HeaderAdd href="/clients/new" label="Add client" />}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="md:w-96 md:shrink-0">
            <SearchBox onChange={onSearch} />
          </div>
          <ClientFilters
            value={filters}
            search={q}
            onChange={(f) => {
              setFilters(f);
              setPage(1);
            }}
          />
        </div>
      </AppHeader>

      <div className="page space-y-6">
        <ClientStats stats={stats} />

        <div ref={table} className="scroll-mt-40">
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
                <Users size={30} aria-hidden />
              </span>
              <p className="font-bold text-ink">{filtered ? "No clients match." : "No clients yet."}</p>
              <p className="mt-1 text-sm text-muted">
                {filtered ? "Try fewer filters or a different search." : "Add your first one with the + button."}
              </p>
            </div>
          )}

          {items && items.length > 0 && (
            <Table
              label="Clients"
              layout="t-clients"
              headers={HEADERS}
              busy={loading}
              footer={
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  noun="clients"
                  onPage={goTo}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                />
              }
            >
              {items.map((c) => (
                <ClientCard key={c.id} client={c} />
              ))}
            </Table>
          )}
        </div>
      </div>

      <Fab href="/clients/new" label="Add client" />
    </>
  );
}
