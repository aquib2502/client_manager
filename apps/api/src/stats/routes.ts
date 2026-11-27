import type { Prisma, PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { addDays, todayIso } from "@cm/shared";
import { dayOf } from "../policies/dto";
import { windowDays } from "../settings/window";

const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const num = (v: Prisma.Decimal | number | null | undefined) => (v == null ? 0 : Number(v));
const OPEN: Prisma.PolicyWhereInput = { renewalStatus: { notIn: ["renewed", "lost"] } };
const LIVE: Prisma.PolicyWhereInput = { deletedAt: null };
const HISTOGRAM_BUCKETS = 24;

/** "YYYY-MM" for `count` months, starting `back` months before the month of `day`. */
export function monthKeys(day: string, back: number, count: number): string[] {
  const [y, m] = day.split("-").map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => {
    const idx = y * 12 + (m - 1) - back + i;
    return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
  });
}

/** Monday (YYYY-MM-DD) of the week containing `day`. */
export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

const lastDayOfMonth = (key: string) => {
  const [y, m] = key.split("-").map(Number) as [number, number];
  return `${key}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

export function registerStatsRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  now: () => Date,
  timeZone: string,
): void {
  /** Everything the dashboard and the clients page chart, in one round trip. */
  app.get("/api/stats", async () => {
    const today = todayIso(now(), timeZone);
    const soonEnd = addDays(today, await windowDays(db));
    // A year back (overdue renewals stay visible) and six months ahead.
    const dueMonths = monthKeys(today, 12, 19);
    const clientMonths = monthKeys(today, 11, 12);
    const thisWeek = mondayOf(today);
    const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisWeek, (i - 11) * 7));

    const [
      clientsTotal,
      clientsWithMobile,
      clientsWithOpen,
      newClients,
      statusGroups,
      typeGroups,
      premiumSum,
      openPremiumSum,
      overdue,
      dueSoon,
      dueRows,
      insurerGroups,
      followUpDays,
    ] = await Promise.all([
      db.client.count({ where: { deletedAt: null } }),
      db.client.count({ where: { deletedAt: null, mobile: { not: null } } }),
      db.client.count({
        where: { deletedAt: null, policies: { some: { ...LIVE, ...OPEN } } },
      }),
      db.client.findMany({
        where: { deletedAt: null, createdAt: { gte: toDate(`${clientMonths[0]}-01`) } },
        select: { createdAt: true },
      }),
      db.policy.groupBy({ by: ["renewalStatus"], where: LIVE, _count: { _all: true } }),
      db.policy.groupBy({ by: ["policyType"], where: LIVE, _count: { _all: true } }),
      db.policy.aggregate({ where: LIVE, _sum: { grossPremium: true } }),
      db.policy.aggregate({ where: { ...LIVE, ...OPEN }, _sum: { grossPremium: true } }),
      db.policy.count({ where: { ...LIVE, ...OPEN, dueDate: { lt: toDate(today) } } }),
      db.policy.count({
        where: { ...LIVE, ...OPEN, dueDate: { gte: toDate(today), lte: toDate(soonEnd) } },
      }),
      db.policy.findMany({
        where: {
          ...LIVE,
          dueDate: {
            gte: toDate(`${dueMonths[0]}-01`),
            lte: toDate(lastDayOfMonth(dueMonths[dueMonths.length - 1]!)),
          },
        },
        select: { dueDate: true, grossPremium: true },
      }),
      db.policy.groupBy({
        by: ["insurer"],
        where: { ...LIVE, insurer: { not: null } },
        _count: { _all: true },
        _sum: { grossPremium: true },
      }),
      db.followUp.findMany({
        where: { policy: LIVE, date: { gte: toDate(weeks[0]!) } },
        select: { date: true },
      }),
    ]);

    const byStatus = { follow_up: 0, promised: 0, renewed: 0, lost: 0, other: 0 };
    for (const g of statusGroups) byStatus[g.renewalStatus] = g._count._all;
    const byType = { New: 0, Rollover: 0, unset: 0 };
    for (const g of typeGroups) byType[g.policyType ?? "unset"] += g._count._all;

    const due = new Map(dueMonths.map((m) => [m, { month: m, count: 0, premium: 0 }]));
    for (const r of dueRows) {
      const bucket = due.get(dayOf(r.dueDate)!.slice(0, 7));
      if (bucket) {
        bucket.count += 1;
        bucket.premium += num(r.grossPremium);
      }
    }

    const newByMonth = new Map(clientMonths.map((m) => [m, 0]));
    for (const c of newClients) {
      const key = todayIso(c.createdAt, timeZone).slice(0, 7);
      if (newByMonth.has(key)) newByMonth.set(key, newByMonth.get(key)! + 1);
    }

    const perWeek = new Map(weeks.map((w) => [w, 0]));
    const monthAgo = addDays(today, -30);
    let last30Days = 0;
    for (const f of followUpDays) {
      const day = dayOf(f.date)!;
      const w = mondayOf(day);
      if (perWeek.has(w)) perWeek.set(w, perWeek.get(w)! + 1);
      if (day >= monthAgo && day <= today) last30Days += 1;
    }

    const topInsurers = insurerGroups
      .map((g) => ({ name: g.insurer!, count: g._count._all, premium: num(g._sum.grossPremium) }))
      .sort((a, b) => b.count - a.count || b.premium - a.premium || a.name.localeCompare(b.name))
      .slice(0, 8);

    return {
      today,
      clients: {
        total: clientsTotal,
        withMobile: clientsWithMobile,
        withOpenPolicies: clientsWithOpen,
        newByMonth: [...newByMonth].map(([month, count]) => ({ month, count })),
      },
      policies: {
        total: Object.values(byStatus).reduce((a, b) => a + b, 0),
        byStatus,
        byType,
        premiumTotal: num(premiumSum._sum.grossPremium),
        premiumOpen: num(openPremiumSum._sum.grossPremium),
        overdue,
        dueSoon,
        dueByMonth: [...due.values()],
        topInsurers,
      },
      followUps: {
        byWeek: [...perWeek].map(([week, count]) => ({ week, count })),
        last30Days,
      },
    };
  });

  /** Options for the policy filter: every insurer with its count, and a premium histogram. */
  app.get("/api/policies/facets", async () => {
    const [insurerGroups, premiums] = await Promise.all([
      db.policy.groupBy({
        by: ["insurer"],
        where: { ...LIVE, insurer: { not: null } },
        _count: { _all: true },
      }),
      db.policy.findMany({
        where: { ...LIVE, grossPremium: { not: null } },
        select: { grossPremium: true },
      }),
    ]);
    const insurers = insurerGroups
      .map((g) => ({ name: g.insurer!, count: g._count._all }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    const values = premiums.map((p) => num(p.grossPremium));
    if (values.length === 0) return { insurers, premium: { min: 0, max: 0, buckets: [] } };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const buckets = new Array<number>(HISTOGRAM_BUCKETS).fill(0);
    const span = max - min;
    for (const v of values) {
      const i = span === 0 ? 0 : Math.floor(((v - min) / span) * HISTOGRAM_BUCKETS);
      buckets[Math.min(HISTOGRAM_BUCKETS - 1, i)]! += 1;
    }
    return { insurers, premium: { min, max, buckets } };
  });
}
