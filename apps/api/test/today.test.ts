import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";

// Fixed calendar day for every test: 2026-11-25 (10:00 UTC = 15:30 in India)
const NOW = new Date("2026-11-25T10:00:00Z");
const d = (day: string) => new Date(`${day}T00:00:00.000Z`);

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];
let clientId: string;

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
beforeEach(async () => {
  await wipeBusinessData();
  clientId = (await prisma.client.create({ data: { name: "Salman Patel", mobile: "9820732667" } }))
    .id;
});
afterAll(() => prisma.$disconnect());

const FAR = "2027-06-01"; // due far in the future: qualifies for nothing by itself

const policy = (policyNo: string, over: Record<string, unknown> = {}, cid = clientId) =>
  prisma.policy.create({ data: { clientId: cid, policyNo, dueDate: d(FAR), ...over } });

const followUp = (policyId: string, date: string, next?: string, note = "n") =>
  prisma.followUp.create({
    data: { policyId, date: d(date), note, nextReminderDate: next ? d(next) : null },
  });

const today = async (a = app, c = cookies) =>
  (await a.inject({ method: "GET", url: "/api/today", cookies: c })).json();
const numbers = (list: { policyNo: string }[]) => list.map((p) => p.policyNo);

describe("reminders", () => {
  it("uses only the latest follow-up: an old due reminder is cancelled by a newer, later one", async () => {
    const p = await policy("A");
    await followUp(p.id, "2026-11-01", "2026-11-10");
    await followUp(p.id, "2026-11-20", "2026-12-05");
    const t = await today();
    expect(numbers(t.reminders)).toEqual([]);
    expect(t.counts).toEqual({ reminders: 0, overdue: 0, dueSoon: 0 });
  });

  it("includes a reminder exactly today and excludes one for tomorrow", async () => {
    const a = await policy("TODAY");
    const b = await policy("TOMORROW");
    await followUp(a.id, "2026-11-20", "2026-11-25");
    await followUp(b.id, "2026-11-20", "2026-11-26");
    expect(numbers((await today()).reminders)).toEqual(["TODAY"]);
  });

  it("includes a long-past reminder and a latest follow-up without any reminder is not a reminder", async () => {
    const a = await policy("LONG-PAST");
    const b = await policy("NO-REMINDER");
    await followUp(a.id, "2026-10-01", "2026-10-05");
    await followUp(b.id, "2026-10-01", "2026-10-05");
    await followUp(b.id, "2026-10-20"); // newer follow-up, no reminder
    expect(numbers((await today()).reminders)).toEqual(["LONG-PAST"]);
  });

  it("has no reminders for a policy without follow-ups", async () => {
    await policy("PLAIN");
    expect((await today()).reminders).toEqual([]);
  });

  it("sorts reminders by reminder date, then client name", async () => {
    const other = await prisma.client.create({ data: { name: "Aaron" } });
    const a = await policy("B-LATE", {}, clientId);
    const b = await policy("A-EARLY", {}, clientId);
    const c = await policy("C-SAME-DAY-ARON", {}, other.id);
    await followUp(a.id, "2026-11-01", "2026-11-24");
    await followUp(b.id, "2026-11-01", "2026-11-20");
    await followUp(c.id, "2026-11-01", "2026-11-24");
    expect(numbers((await today()).reminders)).toEqual(["A-EARLY", "C-SAME-DAY-ARON", "B-LATE"]);
  });
});

describe("overdue and due soon", () => {
  it("puts yesterday in overdue and today and today+30 in due soon, but not today+31", async () => {
    await policy("YESTERDAY", { dueDate: d("2026-11-24") });
    await policy("TODAY", { dueDate: d("2026-11-25") });
    await policy("PLUS30", { dueDate: d("2026-12-25") });
    await policy("PLUS31", { dueDate: d("2026-12-26") });
    const t = await today();
    expect(numbers(t.overdue)).toEqual(["YESTERDAY"]);
    expect(numbers(t.dueSoon)).toEqual(["TODAY", "PLUS30"]);
  });

  it("orders overdue most-overdue first and due soon soonest first", async () => {
    await policy("O2", { dueDate: d("2026-11-20") });
    await policy("O1", { dueDate: d("2026-10-01") });
    await policy("S2", { dueDate: d("2026-12-10") });
    await policy("S1", { dueDate: d("2026-11-26") });
    const t = await today();
    expect(numbers(t.overdue)).toEqual(["O1", "O2"]);
    expect(numbers(t.dueSoon)).toEqual(["S1", "S2"]);
  });

  it("follows the today_window_days setting", async () => {
    await policy("PLUS10", { dueDate: d("2026-12-05") });
    await prisma.setting.create({ data: { key: "today_window_days", value: "10" } });
    expect(numbers((await today()).dueSoon)).toEqual(["PLUS10"]);
    await prisma.setting.update({ where: { key: "today_window_days" }, data: { value: "5" } });
    expect(numbers((await today()).dueSoon)).toEqual([]);
  });

  it("reports today and the window in the response", async () => {
    const t = await today();
    expect(t.today).toBe("2026-11-25");
    expect(t.windowDays).toBe(30);
  });
});

describe("who is excluded", () => {
  it("never shows renewed or lost policies, even with a due reminder or past due date", async () => {
    for (const status of ["renewed", "lost"] as const) {
      const p = await policy(`CLOSED-${status}`, {
        renewalStatus: status,
        dueDate: d("2026-11-01"),
      });
      await followUp(p.id, "2026-11-01", "2026-11-05");
    }
    const t = await today();
    expect(t.counts).toEqual({ reminders: 0, overdue: 0, dueSoon: 0 });
  });

  it("never shows deleted policies or policies of deleted clients", async () => {
    await policy("DELETED", { dueDate: d("2026-11-01"), deletedAt: new Date() });
    const gone = await prisma.client.create({ data: { name: "Gone", deletedAt: new Date() } });
    await policy("GONE-CLIENT", { dueDate: d("2026-11-01") }, gone.id);
    expect((await today()).counts).toEqual({ reminders: 0, overdue: 0, dueSoon: 0 });
  });

  it("shows each policy once, in the highest-priority section", async () => {
    const both = await policy("BOTH", { dueDate: d("2026-11-10") }); // overdue AND reminder due
    await followUp(both.id, "2026-11-01", "2026-11-20");
    const overdueOnly = await policy("OVERDUE-ONLY", { dueDate: d("2026-11-11") });
    const futureReminder = await policy("FUTURE-REMINDER", { dueDate: d("2026-11-12") });
    await followUp(futureReminder.id, "2026-11-20", "2026-12-01");
    void overdueOnly;
    const t = await today();
    expect(numbers(t.reminders)).toEqual(["BOTH"]);
    expect(numbers(t.overdue)).toEqual(["OVERDUE-ONLY", "FUTURE-REMINDER"]);
    expect(t.dueSoon).toEqual([]);
  });
});

describe("item contents", () => {
  it("includes client, vehicle and the latest follow-up (or null)", async () => {
    const vehicle = await prisma.vehicle.create({
      data: { regNo: "MH04KD6738", makeModel: "CRETA" },
    });
    const p = await policy("WITH-FU", { dueDate: d("2026-11-24"), vehicleId: vehicle.id });
    await followUp(p.id, "2026-11-01", "2026-12-01", "older");
    await followUp(p.id, "2026-11-20", "2026-12-02", "newer");
    await policy("NO-FU", { dueDate: d("2026-11-23") });
    const t = await today();
    const withFu = t.overdue.find((i: { policyNo: string }) => i.policyNo === "WITH-FU");
    const noFu = t.overdue.find((i: { policyNo: string }) => i.policyNo === "NO-FU");
    expect(withFu.client).toMatchObject({ name: "Salman Patel", mobile: "9820732667" });
    expect(withFu.vehicle).toMatchObject({ regNo: "MH04KD6738" });
    expect(withFu.lastFollowUp).toMatchObject({ note: "newer", nextReminderDate: "2026-12-02" });
    expect(noFu.lastFollowUp).toBeNull();
  });

  it("counts match the lists", async () => {
    const p = await policy("R", { dueDate: d("2026-11-01") });
    await followUp(p.id, "2026-11-01", "2026-11-02");
    await policy("O", { dueDate: d("2026-11-03") });
    await policy("S", { dueDate: d("2026-11-26") });
    const t = await today();
    expect(t.counts).toEqual({
      reminders: t.reminders.length,
      overdue: t.overdue.length,
      dueSoon: t.dueSoon.length,
    });
    expect(t.counts).toEqual({ reminders: 1, overdue: 1, dueSoon: 1 });
  });
});

describe("large lists never hide a due reminder", () => {
  it("keeps reminders when there are far more overdue policies than the list limit", async () => {
    // 230 overdue policies (more than the per-section limit of 200)...
    await prisma.policy.createMany({
      data: Array.from({ length: 230 }, (_, i) => ({
        clientId,
        policyNo: `BULK-${i}`,
        dueDate: d(i % 2 === 0 ? "2025-01-15" : "2026-11-01"),
      })),
    });
    // ...plus a promised call whose policy is due far in the future, and one with no due date at all.
    const far = await policy("FAR-REMINDER", { dueDate: d("2027-12-31") });
    await followUp(far.id, "2026-11-20", "2026-11-24");
    const none = await policy("NO-DUE-DATE", { dueDate: null });
    await followUp(none.id, "2026-11-20", "2026-11-25");

    const t = await today();
    expect(numbers(t.reminders).sort()).toEqual(["FAR-REMINDER", "NO-DUE-DATE"]);
    expect(t.overdue).toHaveLength(200);
    expect(t.counts.overdue).toBe(230); // the true total, not the list length
    expect(t.truncated).toEqual({ overdue: true, dueSoon: false });
    // the most overdue come first
    expect(t.overdue[0].dueDate).toBe("2025-01-15");
    // nothing is shown twice
    const all = [...t.reminders, ...t.overdue, ...t.dueSoon].map((i: { id: string }) => i.id);
    expect(new Set(all).size).toBe(all.length);
  });

  it("reports no truncation for a normal day", async () => {
    await policy("ONE", { dueDate: d("2026-11-20") });
    expect((await today()).truncated).toEqual({ overdue: false, dueSoon: false });
  });
});

describe("time zone and auth", () => {
  it("at 20:00 UTC it is already the next day in India", async () => {
    const late = await authedApp({ now: () => new Date("2026-11-25T20:00:00Z") });
    await policy("IST", { dueDate: d("2026-11-25") });
    const t = await today(late.app, late.cookies);
    expect(t.today).toBe("2026-11-26");
    expect(numbers(t.overdue)).toEqual(["IST"]);
  });

  it("requires a session", async () => {
    expect((await app.inject({ method: "GET", url: "/api/today" })).statusCode).toBe(401);
  });
});
