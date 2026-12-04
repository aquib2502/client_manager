import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";

// Fixed calendar day: 2026-11-25 (India). Window default 30 days, so "due soon" = up to 2026-12-25.
const NOW = new Date("2026-11-25T10:00:00Z");
const d = (day: string) => new Date(`${day}T00:00:00.000Z`);

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
beforeEach(wipeBusinessData);
afterAll(() => prisma.$disconnect());

const get = async (url: string) => {
  const res = await app.inject({ method: "GET", url, cookies });
  expect(res.statusCode).toBe(200);
  return res.json();
};

async function seed() {
  const a = await prisma.client.create({
    data: { name: "Asha", mobile: "9820000001", createdAt: d("2026-11-03") },
  });
  const b = await prisma.client.create({ data: { name: "Bilal", createdAt: d("2026-09-14") } });
  await prisma.client.create({
    data: { name: "Gone", mobile: "9820000003", deletedAt: d("2026-11-01") },
  });
  const p = (over: Record<string, unknown>) =>
    prisma.policy.create({ data: { clientId: a.id, ...over } });
  const overdue = await p({
    policyNo: "O1",
    dueDate: d("2026-11-10"),
    insurer: "ICICI Lombard",
    grossPremium: 12000,
    policyType: "Rollover",
  });
  await p({ policyNo: "S1", dueDate: d("2026-12-05"), insurer: "ICICI Lombard", grossPremium: 8000, renewalStatus: "promised" });
  await p({ policyNo: "R1", dueDate: d("2026-10-02"), insurer: "TATA AIG", grossPremium: 20000, renewalStatus: "renewed", policyType: "New" });
  await p({ policyNo: "L1", dueDate: d("2027-03-20"), insurer: "TATA AIG", renewalStatus: "lost" });
  await prisma.policy.create({
    data: { clientId: b.id, policyNo: "B1", dueDate: d("2027-01-15"), insurer: "Bajaj", grossPremium: 4000 },
  });
  await p({ policyNo: "DEL", dueDate: d("2026-11-12"), grossPremium: 99999, deletedAt: d("2026-11-20") });
  await prisma.followUp.create({ data: { policyId: overdue.id, date: d("2026-11-24") } });
  await prisma.followUp.create({ data: { policyId: overdue.id, date: d("2026-11-18") } });
  await prisma.followUp.create({ data: { policyId: overdue.id, date: d("2026-11-17") } });
}

describe("GET /api/stats", () => {
  it("summarises live clients and policies, ignoring deleted rows", async () => {
    await seed();
    const s = await get("/api/stats");
    expect(s.today).toBe("2026-11-25");
    expect(s.clients).toMatchObject({ total: 2, withMobile: 1, withOpenPolicies: 2 });
    expect(s.policies.total).toBe(5);
    expect(s.policies.byStatus).toEqual({ follow_up: 2, promised: 1, renewed: 1, lost: 1, other: 0 });
    expect(s.policies.byType).toEqual({ New: 1, Rollover: 1, unset: 3 });
    expect(s.policies.premiumTotal).toBe(44000);
    expect(s.policies.premiumOpen).toBe(24000); // follow-up and promised only
    expect(s.policies.overdue).toBe(1);
    expect(s.policies.dueSoon).toBe(1);
  });

  it("gives nineteen due-date months, a year back and six ahead, zero-filled", async () => {
    await seed();
    const { dueByMonth } = (await get("/api/stats")).policies;
    expect(dueByMonth.map((m: { month: string }) => m.month)).toEqual([
      "2025-11", "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05",
      "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
      "2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05",
    ]);
    const byMonth = Object.fromEntries(
      dueByMonth.map((m: { month: string; count: number; premium: number }) => [m.month, m]),
    );
    expect(byMonth["2026-11"]).toEqual({ month: "2026-11", count: 1, premium: 12000 });
    expect(byMonth["2026-10"]).toEqual({ month: "2026-10", count: 1, premium: 20000 });
    expect(byMonth["2027-03"]).toEqual({ month: "2027-03", count: 1, premium: 0 });
    expect(byMonth["2026-08"]).toEqual({ month: "2026-08", count: 0, premium: 0 });
  });

  it("ranks insurers by number of policies, then premium", async () => {
    await seed();
    const { topInsurers } = (await get("/api/stats")).policies;
    expect(topInsurers).toEqual([
      { name: "ICICI Lombard", count: 2, premium: 20000 },
      { name: "TATA AIG", count: 2, premium: 20000 },
      { name: "Bajaj", count: 1, premium: 4000 },
    ]);
  });

  it("counts follow-ups per week for the last twelve weeks and new clients per month", async () => {
    await seed();
    const s = await get("/api/stats");
    expect(s.followUps.byWeek).toHaveLength(12);
    const weeks = Object.fromEntries(
      s.followUps.byWeek.map((w: { week: string; count: number }) => [w.week, w.count]),
    );
    expect(weeks["2026-11-23"]).toBe(1); // weeks start on Monday
    expect(weeks["2026-11-16"]).toBe(2);
    expect(s.followUps.last30Days).toBe(3);
    expect(s.clients.newByMonth).toHaveLength(12);
    const months = Object.fromEntries(
      s.clients.newByMonth.map((m: { month: string; count: number }) => [m.month, m.count]),
    );
    expect(months["2026-11"]).toBe(1);
    expect(months["2026-09"]).toBe(1);
  });

  it("works on an empty database", async () => {
    const s = await get("/api/stats");
    expect(s.clients.total).toBe(0);
    expect(s.policies.premiumTotal).toBe(0);
    expect(s.policies.topInsurers).toEqual([]);
    expect(s.policies.dueByMonth).toHaveLength(19);
  });

  it("needs a login", async () => {
    const res = await app.inject({ method: "GET", url: "/api/stats" });
    expect(res.statusCode).toBe(401);
  });
});

describe("GET /api/policies/facets", () => {
  it("lists insurers with counts and a premium histogram", async () => {
    await seed();
    const f = await get("/api/policies/facets");
    expect(f.insurers).toEqual([
      { name: "ICICI Lombard", count: 2 },
      { name: "TATA AIG", count: 2 },
      { name: "Bajaj", count: 1 },
    ]);
    expect(f.premium.min).toBe(4000);
    expect(f.premium.max).toBe(20000);
    expect(f.premium.buckets).toHaveLength(24);
    expect(f.premium.buckets.reduce((a: number, b: number) => a + b, 0)).toBe(4);
    expect(f.premium.buckets[0]).toBe(1);
    expect(f.premium.buckets[23]).toBe(1);
  });

  it("returns an empty histogram when no policy has a premium", async () => {
    const f = await get("/api/policies/facets");
    expect(f.premium).toEqual({ min: 0, max: 0, buckets: [] });
  });
});

describe("premium range filter on GET /api/policies", () => {
  it("keeps policies whose gross premium is inside the range", async () => {
    await seed();
    const r = await get("/api/policies?premiumMin=5000&premiumMax=15000");
    expect(r.items.map((p: { policyNo: string }) => p.policyNo).sort()).toEqual(["O1", "S1"]);
  });

  it("ignores values that are not numbers", async () => {
    await seed();
    const r = await get("/api/policies?premiumMin=abc");
    expect(r.total).toBe(5);
  });
});

describe("policy count on GET /api/clients", () => {
  it("reports live policies per client", async () => {
    await seed();
    const r = await get("/api/clients");
    const counts = Object.fromEntries(
      r.items.map((c: { name: string; policyCount: number }) => [c.name, c.policyCount]),
    );
    expect(counts).toEqual({ Asha: 4, Bilal: 1 });
  });
});

describe("period on GET /api/stats", () => {
  it("defaults to today", async () => {
    await seed();
    const { period } = await get("/api/stats");
    expect(period.from).toBe("2026-11-25");
    expect(period.to).toBe("2026-11-25");
    expect(period.days).toEqual([{ day: "2026-11-25", due: 0, followUps: 0 }]);
    expect(period.due).toEqual({
      count: 0,
      premium: 0,
      byStatus: { follow_up: 0, promised: 0, renewed: 0, lost: 0, other: 0 },
    });
  });

  it("counts what falls inside a range, ignoring deleted rows", async () => {
    await seed();
    const { period } = await get("/api/stats?from=2026-11-01&to=2026-11-30");
    expect(period.due.count).toBe(1); // O1; the deleted policy is ignored
    expect(period.due.premium).toBe(12000);
    expect(period.due.byStatus.follow_up).toBe(1);
    expect(period.followUps).toBe(3);
    expect(period.newClients).toBe(1); // Asha, 3 Nov
    expect(period.days).toHaveLength(30);
    const byDay = Object.fromEntries(
      period.days.map((d: { day: string; due: number; followUps: number }) => [d.day, d]),
    );
    expect(byDay["2026-11-10"]).toEqual({ day: "2026-11-10", due: 1, followUps: 0 });
    expect(byDay["2026-11-24"]).toEqual({ day: "2026-11-24", due: 0, followUps: 1 });
    expect(byDay["2026-11-17"].followUps).toBe(1);
  });

  it("counts renewals and new policies created in the range", async () => {
    await seed();
    const old = await prisma.policy.findFirstOrThrow({ where: { policyNo: "O1" } });
    await prisma.policy.create({
      data: {
        clientId: old.clientId,
        policyNo: "O1-2027",
        renewalOfId: old.id,
        dueDate: d("2027-11-10"),
        createdAt: d("2026-11-20"),
      },
    });
    const { period } = await get("/api/stats?from=2026-11-19&to=2026-11-21");
    expect(period.newPolicies).toBe(1);
    expect(period.renewals).toBe(1);
  });

  it("rejects bad dates, a reversed range and a range over a year", async () => {
    for (const q of [
      "from=2026-02-30&to=2026-03-01",
      "from=yesterday&to=2026-11-25",
      "from=2026-11-30&to=2026-11-01",
      "from=2025-01-01&to=2026-11-25",
    ]) {
      const res = await app.inject({ method: "GET", url: `/api/stats?${q}`, cookies });
      expect(res.statusCode, q).toBe(400);
    }
  });
});
