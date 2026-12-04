"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppHeader } from "../../../components/AppHeader";
import { PeriodPicker } from "../../../components/PeriodPicker";
import { AreaChart, BarChart, Donut, Gauge, RankBars, Sparkline } from "../../../components/Charts";
import {
  AlarmClock,
  BellRing,
  CalendarClock,
  CheckCircle2,
  NotebookPen,
  Renewals,
  Rupee,
  Users,
  type AppIcon,
} from "../../../components/icons";
import { STATUS_LABELS } from "../../../components/StatusBadge";
import { Pagination, Table } from "../../../components/Table";
import { TodayRow } from "../../../components/TodayRow";
import { formatDay } from "../../../lib/dueLabel";
import { formatRupees, formatRupeesShort, monthLabel } from "../../../lib/format";
import { periodLabel, rangeText, type Period } from "../../../lib/period";
import { getStats, type Stats } from "../../../lib/statsApi";
import { getToday, type TodayData, type TodayItem } from "../../../lib/todayApi";

const STATUS_COLORS = {
  follow_up: "var(--c-chart-orange)",
  promised: "var(--c-chart-cyan)",
  renewed: "var(--c-chart-green)",
  lost: "var(--c-chart-pink)",
  other: "var(--c-chrome)",
} as const;
const STATUS_ORDER = ["follow_up", "promised", "renewed", "lost", "other"] as const;

function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={`card flex min-w-0 flex-col ${className}`}>
      <div className="card-head">
        <h2>{title}</h2>
        {action}
      </div>
      <div className="flex-1 p-4 sm:p-5">{children}</div>
    </section>
  );
}

function Kpi({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  spark,
  href,
  className = "",
}: {
  label: string;
  value: string;
  sub: ReactNode;
  icon: AppIcon;
  tone: "accent" | "danger" | "warn" | "info" | "ok";
  spark?: number[];
  href?: string;
  className?: string;
}) {
  const tones = {
    accent: "bg-accent-soft text-accent-ink",
    danger: "bg-danger-soft text-danger",
    warn: "bg-warn-soft text-warn",
    info: "bg-info-soft text-info",
    ok: "bg-ok-soft text-ok",
  };
  const sparkColor = {
    accent: "var(--c-chart-orange)",
    danger: "var(--c-chart-pink)",
    warn: "var(--c-chart-orange)",
    info: "var(--c-chart-cyan)",
    ok: "var(--c-chart-green)",
  };
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-bold text-muted">{label}</p>
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>
          <Icon size={19} aria-hidden />
        </span>
      </div>
      <p className="mt-1 text-[28px] leading-tight font-black text-ink tabular-nums sm:text-3xl">{value}</p>
      <p className="text-xs text-muted">{sub}</p>
      {spark && (
        <div className="mt-2 -mb-1">
          <Sparkline values={spark} color={sparkColor[tone]} />
        </div>
      )}
    </>
  );
  const cls = `card flex flex-col p-4 ${className}`;
  return href ? (
    <a href={href} className={`${cls} card-link hover-ring`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

type QueueKey = "reminders" | "overdue" | "dueSoon";
const QUEUE_SIZE = 10;

function Queue({ data, onChanged }: { data: TodayData; onChanged: () => void }) {
  const tabs: { key: QueueKey; label: string; icon: AppIcon; count: number }[] = [
    { key: "overdue", label: "Overdue", icon: AlarmClock, count: data.counts.overdue },
    { key: "reminders", label: "Reminders", icon: BellRing, count: data.counts.reminders },
    { key: "dueSoon", label: "Due soon", icon: CalendarClock, count: data.counts.dueSoon },
  ];
  const first = tabs.find((t) => t.count > 0)?.key ?? "overdue";
  const [tab, setTab] = useState<QueueKey>(first);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(QUEUE_SIZE);
  const rows: TodayItem[] = data[tab];
  const shown = rows.slice((page - 1) * size, page * size);
  const total = data.counts[tab];

  return (
    <section id="queue" aria-label="Follow-up queue" className="scroll-mt-24 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-black text-ink">Follow-up queue</h2>
          <p className="text-sm text-muted">Call, message and log follow-ups without leaving this page.</p>
        </div>
        <div
          role="tablist"
          aria-label="Queue"
          className="grid w-full grid-cols-3 gap-1 rounded-xl bg-surface p-1 shadow-[var(--shadow-card)] sm:flex sm:w-auto"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key);
                setPage(1);
              }}
              className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-[13px] font-bold transition-colors sm:px-3 sm:text-sm ${tab === t.key ? "bg-primary text-on-primary" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
            >
              <t.icon size={16} aria-hidden className="hidden shrink-0 sm:block" />
              <span className="truncate">{t.label}</span>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${tab === t.key ? "bg-accent text-ink" : "bg-surface-2 text-muted"}`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-ok-soft text-ok">
            <CheckCircle2 size={30} aria-hidden />
          </span>
          <p className="font-bold text-ink">Nothing here.</p>
          <p className="text-sm text-muted">
            {tab === "dueSoon"
              ? `No open policies are due in the next ${data.windowDays} days.`
              : "You are all caught up."}
          </p>
        </div>
      ) : (
        <Table
          label={tabs.find((t) => t.key === tab)!.label}
          layout="t-queue"
          headers={[
            { key: "client", label: "Client and vehicle" },
            { key: "due", label: "Due" },
            { key: "note", label: "Last follow-up" },
            { key: "actions", label: "Actions", align: "right" },
          ]}
          footer={
            <>
              <Pagination
                page={page}
                pageSize={size}
                total={rows.length}
                noun="policies"
                onPage={setPage}
                onPageSize={(n) => {
                  setSize(n);
                  setPage(1);
                }}
              />
              {total > rows.length && (
                <p className="mt-2 text-center text-xs text-muted">
                  The first {rows.length} of {total} are listed. Log or renew some to see the rest.
                </p>
              )}
            </>
          }
        >
          {shown.map((i) => (
            <TodayRow key={i.id} item={i} today={data.today} onChanged={onChanged} />
          ))}
        </Table>
      )}
    </section>
  );
}

function SectionTitle({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-xl font-black text-ink">{title}</h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      {action}
    </div>
  );
}

/** Numbers for the chosen period, from /api/stats?from=&to=. */
function PeriodSection({
  stats,
  period,
  busy,
  picker,
}: {
  stats: Stats;
  period: Period;
  busy: boolean;
  picker: ReactNode;
}) {
  const [metric, setMetric] = useState<"followUps" | "due">("followUps");
  const p = stats.period;
  const multiDay = p.days.length > 1;
  const dayLabel = (day: string) => formatDay(day).split(" ").slice(0, 2).join(" ");
  const statusSlices = STATUS_ORDER.map((s) => ({
    label: STATUS_LABELS[s],
    value: p.due.byStatus[s],
    color: STATUS_COLORS[s],
  }));

  return (
    <section aria-label="Selected period" className={`space-y-4 transition-opacity ${busy ? "opacity-60" : ""}`}>
      <SectionTitle title={periodLabel(period)} note={rangeText(p)} action={picker} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi
          label="Renewals due"
          value={String(p.due.count)}
          sub={`${formatRupeesShort(p.due.premium)} premium`}
          icon={CalendarClock}
          tone="warn"
          spark={multiDay ? p.days.map((d) => d.due) : undefined}
        />
        <Kpi
          label="Follow-ups"
          value={String(p.followUps)}
          sub="logged"
          icon={NotebookPen}
          tone="ok"
          spark={multiDay ? p.days.map((d) => d.followUps) : undefined}
        />
        <Kpi
          label="Renewed"
          value={String(p.renewals)}
          sub="renewals completed"
          icon={Renewals}
          tone="info"
        />
        <Kpi
          label="New clients"
          value={String(p.newClients)}
          sub={`${p.newPolicies} new ${p.newPolicies === 1 ? "policy" : "policies"}`}
          icon={Users}
          tone="accent"
        />
      </div>

      {multiDay ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Panel
            title="Day by day"
            className="lg:col-span-2"
            action={
              <div role="tablist" aria-label="Measure" className="flex rounded-lg bg-surface-2 p-0.5 text-xs font-bold">
                {(["followUps", "due"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={metric === m}
                    onClick={() => setMetric(m)}
                    className={`min-h-8 rounded-md px-2.5 transition-colors ${metric === m ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                  >
                    {m === "followUps" ? "Follow-ups" : "Renewals due"}
                  </button>
                ))}
              </div>
            }
          >
            <BarChart
              key={`${metric}-${p.from}-${p.to}`}
              height={220}
              color={metric === "due" ? "var(--c-chart-orange)" : "var(--c-chrome)"}
              accent={metric === "due" ? "var(--c-chrome)" : "var(--c-chart-orange)"}
              format={(v) => (metric === "due" ? `${v} due` : `${v} follow-ups`)}
              data={p.days.map((d) => ({
                label: dayLabel(d.day),
                note: formatDay(d.day),
                value: metric === "due" ? d.due : d.followUps,
              }))}
            />
          </Panel>
          <Panel title="Status of renewals due">
            <Donut center={String(p.due.count)} caption="due" slices={statusSlices} />
          </Panel>
        </div>
      ) : (
        <Panel title="Status of renewals due">
          {p.due.count === 0 ? (
            <p className="py-2 text-sm text-muted">No renewals fall due on {formatDay(p.from)}.</p>
          ) : (
            <Donut center={String(p.due.count)} caption="due" slices={statusSlices} />
          )}
        </Panel>
      )}
    </section>
  );
}

function Overview({ stats, windowDays }: { stats: Stats; windowDays: number }) {
  const [metric, setMetric] = useState<"count" | "premium">("count");
  const { policies, followUps } = stats;
  const open = policies.byStatus.follow_up + policies.byStatus.promised;
  const closed = policies.byStatus.renewed + policies.byStatus.lost;
  const rate = closed > 0 ? policies.byStatus.renewed / closed : 0;
  const months = policies.dueByMonth;
  const current = months.findIndex((m) => m.month === stats.today.slice(0, 7));

  return (
    <div className="enter space-y-6">
      <SectionTitle title="Your book" note="Everything on file right now" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi
          label="Premium book"
          value={formatRupeesShort(policies.premiumTotal)}
          sub={`${policies.total} policies, gross premium`}
          icon={Rupee}
          tone="accent"
          spark={months.map((m) => m.premium)}
        />
        <Kpi
          label="Open renewals"
          value={String(open)}
          sub={`${formatRupeesShort(policies.premiumOpen)} at stake`}
          icon={Renewals}
          tone="info"
          spark={months.map((m) => m.count)}
        />
        <Kpi
          label="Overdue"
          value={String(policies.overdue)}
          sub="past due, still open"
          icon={AlarmClock}
          tone="danger"
          href="#queue"
        />
        <Kpi
          label="Due soon"
          value={String(policies.dueSoon)}
          sub={`in the next ${windowDays} days`}
          icon={BellRing}
          tone="warn"
          href="#queue"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel
          title="Renewals by month"
          className="lg:col-span-2"
          action={
            <div role="tablist" aria-label="Measure" className="flex rounded-lg bg-surface-2 p-0.5 text-xs font-bold">
              {(["count", "premium"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={metric === m}
                  onClick={() => setMetric(m)}
                  className={`min-h-8 rounded-md px-3 transition-colors ${metric === m ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                >
                  {m === "count" ? "Policies" : "Premium"}
                </button>
              ))}
            </div>
          }
        >
          <AreaChart
            key={metric}
            height={300}
            highlight={current >= 0 ? current : undefined}
            format={metric === "count" ? (v) => `${v} due` : (v) => formatRupees(v)}
            data={months.map((m) => ({
              label: monthLabel(m.month),
              note: monthLabel(m.month, true),
              value: metric === "count" ? m.count : m.premium,
            }))}
          />
          <p className="mt-2 text-xs text-subtle">The last twelve months, this month (dashed line) and six months ahead.</p>
        </Panel>

        <Panel title="Status mix">
          <Donut
            center={String(policies.total)}
            caption="policies"
            slices={STATUS_ORDER.map((s) => ({
              label: STATUS_LABELS[s],
              value: policies.byStatus[s],
              color: STATUS_COLORS[s],
            }))}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Panel title="Top insurers">
          {policies.topInsurers.length === 0 ? (
            <p className="text-sm text-muted">Insurers appear here once policies have one.</p>
          ) : (
            <RankBars
              items={policies.topInsurers.map((i) => ({
                label: i.name,
                value: i.count,
                sub: formatRupeesShort(i.premium),
              }))}
            />
          )}
        </Panel>

        <Panel title="Follow-up activity">
          <BarChart
            height={230}
            highlight={followUps.byWeek.length - 1}
            format={(v) => `${v} follow-ups`}
            data={followUps.byWeek.map((w) => ({
              label: formatDay(w.week).split(" ").slice(0, 2).join(" "),
              note: `Week of ${formatDay(w.week)}`,
              value: w.count,
            }))}
          />
          <p className="mt-2 text-xs text-subtle">Follow-ups logged per week, last twelve weeks.</p>
        </Panel>

        <Panel title="Renewal rate" className="md:col-span-2 lg:col-span-1">
          <div className="flex h-full items-center gap-5">
            <Gauge value={rate} label="renewed" color="var(--c-chart-green)" size={132} />
            <div className="min-w-0 flex-1 space-y-3 text-sm">
              <p className="text-muted">
                <b className="text-ink">{policies.byStatus.renewed}</b> renewed and{" "}
                <b className="text-ink">{policies.byStatus.lost}</b> lost so far.
              </p>
              <div>
                <p className="mb-1.5 text-xs font-bold text-muted">Policy type</p>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-2">
                  {(["New", "Rollover", "unset"] as const).map((k, i) => (
                    <span
                      key={k}
                      title={`${k === "unset" ? "Not set" : k}: ${policies.byType[k]}`}
                      style={{
                        width: `${policies.total ? (policies.byType[k] / policies.total) * 100 : 0}%`,
                        background: ["var(--c-chart-orange)", "var(--c-chrome)", "var(--c-line-strong)"][i],
                      }}
                    />
                  ))}
                </div>
                <p className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-muted">
                  <span>New {policies.byType.New}</span>
                  <span>Rollover {policies.byType.Rollover}</span>
                  <span>Not set {policies.byType.unset}</span>
                </p>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export default function TodayPage() {
  const [data, setData] = useState<TodayData | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [period, setPeriod] = useState<Period | null>(null); // null until the server says what "today" is
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Reloads (after a follow-up, or a new period) keep the old numbers on screen instead of flashing.
  const load = useCallback(async (p: Period | null) => {
    setBusy(true);
    try {
      const [t, s] = await Promise.all([getToday(), getStats(p ?? undefined)]);
      setData(t);
      setStats(s);
      if (!p) setPeriod({ key: "today", from: s.period.from, to: s.period.to });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load(null);
  }, [load]);

  const changePeriod = (p: Period) => {
    setPeriod(p);
    void load(p);
  };
  const reload = useCallback(() => load(period), [load, period]);

  const total = useMemo(
    () => (data ? data.counts.reminders + data.counts.overdue + data.counts.dueSoon : 0),
    [data],
  );

  return (
    <>
      <AppHeader
        title="Dashboard"
        subtitle={data ? `${formatDay(data.today)} · ${total} to follow up` : undefined}
      />

      <div className="page space-y-8">
        {error && (
          <div role="alert" className="alert-error">
            {error}{" "}
            <button type="button" onClick={reload} className="min-h-11 font-bold underline">
              Retry
            </button>
          </div>
        )}

        {(!data || !stats) && !error && (
          <div role="status" aria-label="Loading dashboard" className="space-y-6">
            <div className="skeleton h-10 w-48 rounded-lg" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-36" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="skeleton h-80 lg:col-span-2" />
              <div className="skeleton h-80" />
            </div>
          </div>
        )}

        {data && stats && period && (
          <>
            <PeriodSection
              stats={stats}
              period={period}
              busy={busy}
              picker={<PeriodPicker value={period} today={data.today} onChange={changePeriod} />}
            />
            <Overview stats={stats} windowDays={data.windowDays} />
            <Queue data={data} onChanged={reload} />
          </>
        )}
      </div>
    </>
  );
}
