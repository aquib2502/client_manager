"use client";

import { useCallback, useEffect, useState } from "react";
import { TodayRow } from "../../../components/TodayRow";
import { formatDay } from "../../../lib/dueLabel";
import { getToday, type TodayData, type TodayItem } from "../../../lib/todayApi";

function Section({
  title,
  hint,
  items,
  total,
  today,
  onChanged,
  accent,
}: {
  title: string;
  hint: string;
  items: TodayItem[];
  /** True number of policies in this section (may exceed the rows shown). */
  total: number;
  today: string;
  onChanged: () => void;
  accent: string;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className={`text-base font-bold ${accent}`}>
          {title} <span className="text-sm font-semibold">({total})</span>
        </h2>
        <span className="text-xs text-slate-500">{hint}</span>
      </div>
      <ul className="space-y-2">
        {items.map((i) => (
          <TodayRow key={i.id} item={i} today={today} onChanged={onChanged} />
        ))}
      </ul>
      {total > items.length && (
        <p className="text-center text-xs text-slate-500">
          Showing the first {items.length} of {total}. Log or renew some to see the rest.
        </p>
      )}
    </section>
  );
}

export default function TodayPage() {
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState("");

  // Silent reloads (after logging a follow-up) keep the old list on screen instead of flashing.
  const load = useCallback(async () => {
    try {
      setData(await getToday());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const total = data ? data.counts.reminders + data.counts.overdue + data.counts.dueSoon : 0;

  return (
    <>
      <header className="bg-navy px-4 py-4 text-white">
        <h1 className="text-xl font-bold">Today</h1>
        {data && (
          <p className="text-sm text-indigo-200">
            {formatDay(data.today)} &middot; {total} to follow up
          </p>
        )}
      </header>

      <div className="space-y-5 p-4">
        {error && (
          <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            {error}{" "}
            <button
              type="button"
              onClick={() => load()}
              className="min-h-11 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {!data && !error && (
          <div role="status" aria-label="Loading today" className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        )}

        {data && total === 0 && (
          <div className="py-12 text-center">
            <p className="text-lg font-semibold text-slate-700">All clear.</p>
            <p className="text-slate-500">Nothing to follow up today.</p>
            <p className="mt-2 text-xs text-slate-400">
              Policies due in the next {data.windowDays} days will show up here.
            </p>
          </div>
        )}

        {data && (
          <>
            <Section
              title="Reminders"
              hint="You asked to be reminded"
              accent="text-blue-700"
              items={data.reminders}
              total={data.counts.reminders}
              today={data.today}
              onChanged={load}
            />
            <Section
              title="Overdue"
              hint="Past the due date"
              accent="text-rose-700"
              items={data.overdue}
              total={data.counts.overdue}
              today={data.today}
              onChanged={load}
            />
            <Section
              title="Due soon"
              hint={`Next ${data.windowDays} days`}
              accent="text-amber-700"
              items={data.dueSoon}
              total={data.counts.dueSoon}
              today={data.today}
              onChanged={load}
            />
          </>
        )}
      </div>
    </>
  );
}
