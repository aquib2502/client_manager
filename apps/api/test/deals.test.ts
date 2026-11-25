import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { NIL_UUID, authedApp, wipeBusinessData } from "./helpers";

const NOW = new Date("2026-11-25T10:00:00Z");

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
beforeEach(() => wipeBusinessData());
afterAll(() => prisma.$disconnect());

const post = (payload: Record<string, unknown>) =>
  app.inject({ method: "POST", url: "/api/deals", payload, cookies });
const get = (url: string) => app.inject({ method: "GET", url, cookies });
const patch = (id: string, payload: Record<string, unknown>) =>
  app.inject({ method: "PATCH", url: `/api/deals/${id}`, payload, cookies });
const mk = async (payload: Record<string, unknown>) => (await post(payload)).json();
const addExpense = (id: string, amount: number | string, extra: Record<string, unknown> = {}) =>
  app.inject({
    method: "POST",
    url: `/api/deals/${id}/expenses`,
    payload: { amount, ...extra },
    cookies,
  });
const client = (name: string, mobile?: string) => prisma.client.create({ data: { name, mobile } });

describe("create", () => {
  it("saves with only a vehicle and returns the full picture", async () => {
    const res = await post({ vehicle: { makeModel: "Honda Activa" } });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      status: "in_stock",
      vehicle: { makeModel: "Honda Activa", regNo: null },
      seller: null,
      buyer: null,
      buyPrice: null,
      sellPrice: null,
      expensesTotal: 0,
      costSoFar: 0,
      profit: null,
      expenseCount: 0,
      attachmentCount: 0,
    });
  });

  it("needs a vehicle identified by reg no or make/model, with a field error", async () => {
    for (const payload of [
      {},
      { vehicle: {} },
      { vehicle: { fuel: "Petrol" } },
      { buyPrice: 1000 },
    ]) {
      const res = await post(payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
      expect(res.json().error.fields.vehicle).toMatch(/registration number or make/i);
    }
    expect((await post({ vehicle: { regNo: "MH01AA0001" } })).statusCode).toBe(201);
  });

  it("stores prices, dates and notes", async () => {
    const d = await mk({
      vehicle: { regNo: "mh 04 kd 6738", makeModel: "Creta", kind: "Car" },
      buyPrice: 450000.5,
      buyDate: "2026-11-01",
      notes: "single owner \u{1F697}",
    });
    expect(d).toMatchObject({
      buyPrice: 450000.5,
      buyDate: "2026-11-01",
      notes: "single owner \u{1F697}",
    });
    expect(d.vehicle).toMatchObject({ regNo: "MH04KD6738", kind: "Car" });
  });

  it("rejects bad prices and dates with field errors", async () => {
    const v = { vehicle: { makeModel: "A" } };
    const bad = [
      [{ buyPrice: -5 }, "buyPrice"],
      [{ sellPrice: 10000000000 }, "sellPrice"],
      [{ buyDate: "2026-02-30" }, "buyDate"],
      [{ status: "maybe" }, "status"],
      [{ buyerMobile: "12" }, "buyerMobile"],
    ] as const;
    for (const [extra, field] of bad) {
      const res = await post({ ...v, ...extra });
      expect(res.statusCode, field).toBe(400);
      expect(res.json().error.fields[field], field).toBeTruthy();
    }
  });

  it("reuses the vehicle for the same registration, but never for a NEW placeholder", async () => {
    await mk({ vehicle: { regNo: "MH04KD6738" } });
    await mk({ vehicle: { regNo: "mh 04 kd-6738" } });
    expect(await prisma.vehicle.count()).toBe(1);
    await wipeBusinessData();
    const a = await mk({ vehicle: { regNo: "NEW MUMBAI MH 47", makeModel: "Lexus" } });
    const b = await mk({ vehicle: { regNo: "NEW MUMBAI MH 47", makeModel: "Audi" } });
    expect(await prisma.vehicle.count()).toBe(2);
    expect(a.vehicle).toMatchObject({
      regNo: null,
      regNote: "NEW MUMBAI MH 47",
      makeModel: "Lexus",
    });
    expect(b.vehicle.makeModel).toBe("Audi");
  });
});

describe("who it was bought from and sold to", () => {
  it("links a client and shows their current name and phone", async () => {
    const c = await client("Raju Seller", "9820732667");
    const d = await mk({ vehicle: { makeModel: "A" }, sellerClientId: c.id });
    expect(d.seller).toEqual({
      clientId: c.id,
      name: "Raju Seller",
      mobile: "9820732667",
      deleted: false,
    });
    await prisma.client.update({ where: { id: c.id }, data: { name: "Raju Renamed" } });
    expect((await get(`/api/deals/${d.id}`)).json().seller.name).toBe("Raju Renamed");
  });

  it("accepts typed walk-in details with the phone cleaned", async () => {
    const d = await mk({
      vehicle: { makeModel: "A" },
      buyerName: "Walk In",
      buyerMobile: "98207 32667",
    });
    expect(d.buyer).toEqual({
      clientId: null,
      name: "Walk In",
      mobile: "9820732667",
      deleted: false,
    });
  });

  it("clears typed details when a client is linked", async () => {
    const c = await client("Linked");
    const d = await mk({
      vehicle: { makeModel: "A" },
      sellerClientId: c.id,
      sellerName: "Typed",
      sellerMobile: "9000000001",
    });
    const row = await prisma.vehicleDeal.findUniqueOrThrow({ where: { id: d.id } });
    expect(row.sellerName).toBeNull();
    expect(row.sellerMobile).toBeNull();
    expect(d.seller.name).toBe("Linked");
  });

  it("refuses an unknown or deleted client with a field error", async () => {
    const gone = await prisma.client.create({ data: { name: "Gone", deletedAt: new Date() } });
    for (const id of [NIL_UUID, gone.id]) {
      const res = await post({ vehicle: { makeModel: "A" }, sellerClientId: id });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.fields.sellerClientId).toBeTruthy();
    }
  });

  it("marks a party whose client was deleted", async () => {
    const c = await client("Soon Gone");
    const d = await mk({ vehicle: { makeModel: "A" }, buyerClientId: c.id });
    await prisma.client.update({ where: { id: c.id }, data: { deletedAt: new Date() } });
    expect((await get(`/api/deals/${d.id}`)).json().buyer).toMatchObject({
      name: "Soon Gone",
      deleted: true,
    });
  });
});

describe("profit", () => {
  it("is sell - buy - expenses, exact to the paisa, only for sold deals with both prices", async () => {
    const d = await mk({
      vehicle: { makeModel: "A" },
      buyPrice: 200000.1,
      sellPrice: 260000.3,
      status: "sold",
    });
    await addExpense(d.id, 0.1);
    await addExpense(d.id, 0.1);
    const got = (await get(`/api/deals/${d.id}`)).json();
    expect(got.expensesTotal).toBe(0.2);
    expect(got.costSoFar).toBe(200000.3);
    expect(got.profit).toBe(60000);
  });

  it("is null (not 0 or NaN) when unsold or a price is missing", async () => {
    const stock = await mk({ vehicle: { makeModel: "A" }, buyPrice: 100, sellPrice: 150 }); // in stock
    const noBuy = await mk({ vehicle: { makeModel: "B" }, sellPrice: 150, status: "sold" });
    const noSell = await mk({ vehicle: { makeModel: "C" }, buyPrice: 100, status: "sold" });
    for (const d of [stock, noBuy, noSell]) expect(d.profit).toBeNull();
    expect(stock.costSoFar).toBe(100);
    expect(noBuy.costSoFar).toBe(0);
  });

  it("follows edits to prices and expenses", async () => {
    const d = await mk({
      vehicle: { makeModel: "A" },
      buyPrice: 1000,
      sellPrice: 1500,
      status: "sold",
    });
    expect(d.profit).toBe(500);
    expect((await patch(d.id, { sellPrice: 1800 })).json().profit).toBe(800);
    const exp = (await addExpense(d.id, 300)).json();
    expect((await get(`/api/deals/${d.id}`)).json().profit).toBe(500);
    await app.inject({ method: "DELETE", url: `/api/deals/${d.id}/expenses/${exp.id}`, cookies });
    expect((await get(`/api/deals/${d.id}`)).json().profit).toBe(800);
    expect((await patch(d.id, { sellPrice: null })).json().profit).toBeNull();
  });
});

describe("update", () => {
  it("marks a deal sold with the sale details", async () => {
    const buyer = await client("Buyer Bob", "9111111111");
    const d = await mk({ vehicle: { makeModel: "A" }, buyPrice: 50000 });
    const res = await patch(d.id, {
      status: "sold",
      sellPrice: 65000,
      sellDate: "2026-11-24",
      buyerClientId: buyer.id,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: "sold",
      sellPrice: 65000,
      sellDate: "2026-11-24",
      profit: 15000,
    });
    expect(res.json().buyer.name).toBe("Buyer Bob");
  });

  it("changes only what is sent, and clears with empty values", async () => {
    const d = await mk({
      vehicle: { makeModel: "A" },
      buyPrice: 100,
      notes: "keep",
      buyDate: "2026-11-01",
    });
    const res = await patch(d.id, { buyPrice: "", buyDate: null });
    expect(res.json()).toMatchObject({ buyPrice: null, buyDate: null, notes: "keep" });
  });

  it("switching a linked party to typed details removes the link", async () => {
    const c = await client("Linked");
    const d = await mk({ vehicle: { makeModel: "A" }, sellerClientId: c.id });
    const res = await patch(d.id, {
      sellerClientId: null,
      sellerName: "Now Typed",
      sellerMobile: "9000000009",
    });
    expect(res.json().seller).toMatchObject({ clientId: null, name: "Now Typed" });
  });

  it("updates the deal's own vehicle without creating orphans, and fills in a reg no that arrives later", async () => {
    const d = await mk({ vehicle: { makeModel: "Activa" } });
    const a = await patch(d.id, { vehicle: { makeModel: "Activa 6G", fuel: "Petrol" } });
    expect(a.json().vehicle).toMatchObject({
      id: d.vehicle.id,
      makeModel: "Activa 6G",
      fuel: "Petrol",
    });
    const b = await patch(d.id, { vehicle: { regNo: "mh 47 ab 1234" } });
    expect(b.json().vehicle).toMatchObject({
      id: d.vehicle.id,
      regNo: "MH47AB1234",
      makeModel: "Activa 6G",
    });
    expect(await prisma.vehicle.count()).toBe(1);
  });

  it("rejects bad values and status can not be cleared", async () => {
    const d = await mk({ vehicle: { makeModel: "A" } });
    expect((await patch(d.id, { buyPrice: -1 })).statusCode).toBe(400);
    expect((await patch(d.id, { status: "maybe" })).statusCode).toBe(400);
    expect((await patch(d.id, { status: null })).statusCode).toBe(400);
    expect((await patch(d.id, { sellerClientId: NIL_UUID })).statusCode).toBe(400);
  });
});

describe("list, search and order", () => {
  it("filters by status", async () => {
    await mk({ vehicle: { makeModel: "Stock Bike" } });
    await mk({ vehicle: { makeModel: "Sold Bike" }, status: "sold" });
    const names = async (qs: string) =>
      ((await get(`/api/deals${qs}`)).json().items as { vehicle: { makeModel: string } }[]).map(
        (i) => i.vehicle.makeModel,
      );
    expect(await names("?status=in_stock")).toEqual(["Stock Bike"]);
    expect(await names("?status=sold")).toEqual(["Sold Bike"]);
    expect((await names("")).sort()).toEqual(["Sold Bike", "Stock Bike"]);
    expect((await get("/api/deals?status=banana")).statusCode).toBe(200);
  });

  it("finds by registration, make/model, typed party names and linked client names", async () => {
    const buyer = await client("Linked Buyer");
    await mk({
      vehicle: { regNo: "MH04KD6738", makeModel: "Hyundai Creta" },
      buyerClientId: buyer.id,
      sellerName: "Typed Seller",
    });
    for (const q of ["kd6738", "mh 04", "creta", "typed sell", "linked buy"]) {
      const res = await get(`/api/deals?q=${encodeURIComponent(q)}`);
      expect(res.json().items, q).toHaveLength(1);
    }
    for (const q of ["%", "_", "zzz"]) {
      expect((await get(`/api/deals?q=${encodeURIComponent(q)}`)).json().items, q).toHaveLength(0);
    }
  });

  it("lists vehicles in stock first, newest purchase first, and pages 20 at a time", async () => {
    await mk({ vehicle: { makeModel: "Sold Old" }, status: "sold", buyDate: "2026-01-01" });
    await mk({ vehicle: { makeModel: "Stock Old" }, buyDate: "2026-02-01" });
    await mk({ vehicle: { makeModel: "Stock New" }, buyDate: "2026-10-01" });
    const items = (await get("/api/deals")).json().items as { vehicle: { makeModel: string } }[];
    expect(items.map((i) => i.vehicle.makeModel)).toEqual(["Stock New", "Stock Old", "Sold Old"]);
    await wipeBusinessData();
    for (let i = 0; i < 25; i++) await mk({ vehicle: { makeModel: `Bike ${i}` } });
    const p1 = (await get("/api/deals")).json();
    expect(p1.items).toHaveLength(20);
    expect(p1.total).toBe(25);
    expect((await get("/api/deals?page=2")).json().items).toHaveLength(5);
  });

  it("never answers 500 for repeated parameters", async () => {
    for (const qs of ["q=a&q=b", "status=sold&status=in_stock", "page=1&page=2"]) {
      expect((await get(`/api/deals?${qs}`)).statusCode, qs).toBe(200);
    }
  });
});

describe("summary", () => {
  it("adds up stock money and sold profit, ignoring deleted deals and deals without prices", async () => {
    const s1 = await mk({ vehicle: { makeModel: "S1" }, buyPrice: 100000 });
    await addExpense(s1.id, 5000);
    await mk({ vehicle: { makeModel: "S2" }, buyPrice: 50000 });
    await mk({ vehicle: { makeModel: "S3" }, buyPrice: 70000, status: "sold", sellPrice: 90000 });
    await mk({ vehicle: { makeModel: "S4" }, status: "sold", sellPrice: 40000 }); // no buy price
    const gone = await mk({ vehicle: { makeModel: "Gone" }, buyPrice: 999999 });
    await app.inject({ method: "DELETE", url: `/api/deals/${gone.id}`, cookies });
    const summary = (await get("/api/deals/summary")).json();
    expect(summary.inStock).toEqual({ count: 2, invested: 155000 });
    expect(summary.sold).toEqual({ count: 2, profit: 20000, withoutPrices: 1 });
  });

  it("is all zeros with no deals", async () => {
    expect((await get("/api/deals/summary")).json()).toEqual({
      inStock: { count: 0, invested: 0 },
      sold: { count: 0, profit: 0, withoutPrices: 0 },
    });
  });
});

describe("read, delete, restore and access", () => {
  it("deletes softly, hides, and restores", async () => {
    const d = await mk({ vehicle: { makeModel: "A" } });
    expect(
      (await app.inject({ method: "DELETE", url: `/api/deals/${d.id}`, cookies })).statusCode,
    ).toBe(204);
    expect((await get(`/api/deals/${d.id}`)).statusCode).toBe(404);
    expect((await get("/api/deals")).json().total).toBe(0);
    expect(
      (await app.inject({ method: "POST", url: `/api/deals/${d.id}/restore`, cookies })).statusCode,
    ).toBe(200);
    expect((await get("/api/deals")).json().total).toBe(1);
  });

  it("returns the expenses newest first on the detail, not on the list", async () => {
    const d = await mk({ vehicle: { makeModel: "A" } });
    await addExpense(d.id, 10, { date: "2026-11-01", note: "first" });
    await addExpense(d.id, 20, { date: "2026-11-10", note: "second" });
    const detail = (await get(`/api/deals/${d.id}`)).json();
    expect(detail.expenses.map((e: { note: string }) => e.note)).toEqual(["second", "first"]);
    const listed = (await get("/api/deals")).json().items[0];
    expect(listed.expenses).toBeUndefined();
    expect(listed.expenseCount).toBe(2);
  });

  it("returns a clean 404 for unknown, deleted and non-uuid ids", async () => {
    const d = await mk({ vehicle: { makeModel: "A" } });
    await app.inject({ method: "DELETE", url: `/api/deals/${d.id}`, cookies });
    for (const id of [NIL_UUID, d.id, "nope"]) {
      for (const method of ["GET", "PATCH", "DELETE"] as const) {
        const res = await app.inject({
          method,
          url: `/api/deals/${id}`,
          payload: method === "PATCH" ? { notes: "x" } : undefined,
          cookies,
        });
        expect(res.statusCode, `${method} ${id}`).toBe(404);
      }
    }
  });

  it("requires a session", async () => {
    for (const [method, url] of [
      ["GET", "/api/deals"],
      ["GET", "/api/deals/summary"],
      ["POST", "/api/deals"],
    ] as const) {
      expect((await app.inject({ method, url })).statusCode, url).toBe(401);
    }
  });
});
