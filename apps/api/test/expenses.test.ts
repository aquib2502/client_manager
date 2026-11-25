import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { NIL_UUID, authedApp, wipeBusinessData } from "./helpers";

const NOW = new Date("2026-11-25T10:00:00Z");

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];
let dealId: string;

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
beforeEach(async () => {
  await wipeBusinessData();
  const res = await app.inject({
    method: "POST",
    url: "/api/deals",
    payload: {
      vehicle: { makeModel: "Activa" },
      buyPrice: 50000,
      sellPrice: 60000,
      status: "sold",
    },
    cookies,
  });
  dealId = res.json().id;
});
afterAll(() => prisma.$disconnect());

const add = (payload: Record<string, unknown>, id = dealId) =>
  app.inject({ method: "POST", url: `/api/deals/${id}/expenses`, payload, cookies });
const profit = async () =>
  (await app.inject({ method: "GET", url: `/api/deals/${dealId}`, cookies })).json().profit;

describe("adding an expense", () => {
  it("needs only an amount; the date defaults to today in the app time zone", async () => {
    const res = await add({ amount: 1500 });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      dealId,
      amount: 1500,
      date: "2026-11-25",
      category: null,
      note: null,
    });
  });

  it("at 20:00 UTC the default date is already tomorrow in India", async () => {
    const late = await authedApp({ now: () => new Date("2026-11-25T20:00:00Z") });
    const res = await late.app.inject({
      method: "POST",
      url: `/api/deals/${dealId}/expenses`,
      payload: { amount: 1 },
      cookies: late.cookies,
    });
    expect(res.json().date).toBe("2026-11-26");
  });

  it("stores date, category, note and numeric text amounts", async () => {
    const res = await add({
      amount: "2500.50",
      date: "2026-11-20",
      category: "Paint",
      note: "Front bumper \u{1F697}",
    });
    expect(res.json()).toMatchObject({
      amount: 2500.5,
      date: "2026-11-20",
      category: "Paint",
      note: "Front bumper \u{1F697}",
    });
  });

  it("refuses a missing, negative, huge or non-numeric amount with a field error", async () => {
    for (const amount of [undefined, "", "abc", -1, 10000000000]) {
      const res = await add({ amount });
      expect(res.statusCode, String(amount)).toBe(400);
      expect(res.json().error.fields.amount).toBeTruthy();
    }
    expect((await add({ amount: 1, date: "2026-02-30" })).statusCode).toBe(400);
  });

  it("answers 404 for an unknown, deleted or non-uuid deal", async () => {
    await app.inject({ method: "DELETE", url: `/api/deals/${dealId}`, cookies });
    for (const id of [NIL_UUID, dealId, "nope"])
      expect((await add({ amount: 1 }, id)).statusCode, id).toBe(404);
  });
});

describe("editing and deleting", () => {
  it("edits an expense, can clear category and note, and the profit follows", async () => {
    const e = (await add({ amount: 1000, category: "Repair", note: "engine" })).json();
    expect(await profit()).toBe(9000);
    const res = await app.inject({
      method: "PATCH",
      url: `/api/deals/${dealId}/expenses/${e.id}`,
      payload: { amount: 2500, category: "", note: null },
      cookies,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ amount: 2500, category: null, note: null });
    expect(await profit()).toBe(7500);
  });

  it("rejects a bad edit and keeps the old values", async () => {
    const e = (await add({ amount: 1000 })).json();
    const res = await app.inject({
      method: "PATCH",
      url: `/api/deals/${dealId}/expenses/${e.id}`,
      payload: { amount: -5 },
      cookies,
    });
    expect(res.statusCode).toBe(400);
    expect(await profit()).toBe(9000);
  });

  it("deletes an expense permanently and the profit recovers", async () => {
    const e = (await add({ amount: 4000 })).json();
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/deals/${dealId}/expenses/${e.id}`,
          cookies,
        })
      ).statusCode,
    ).toBe(204);
    expect(await prisma.dealExpense.count()).toBe(0);
    expect(await profit()).toBe(10000);
  });

  it("answers 404 for an unknown expense, an expense of another deal, and bad ids", async () => {
    const other = (
      await app.inject({
        method: "POST",
        url: "/api/deals",
        payload: { vehicle: { makeModel: "Other" } },
        cookies,
      })
    ).json();
    const e = (await add({ amount: 1 }, other.id)).json();
    for (const method of ["PATCH", "DELETE"] as const) {
      for (const eid of [NIL_UUID, "nope", e.id]) {
        const res = await app.inject({
          method,
          url: `/api/deals/${dealId}/expenses/${eid}`,
          payload: method === "PATCH" ? { amount: 5 } : undefined,
          cookies,
        });
        expect(res.statusCode, `${method} ${eid}`).toBe(404);
      }
    }
  });

  it("requires a session", async () => {
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/deals/${dealId}/expenses`,
          payload: { amount: 1 },
        })
      ).statusCode,
    ).toBe(401);
  });
});
