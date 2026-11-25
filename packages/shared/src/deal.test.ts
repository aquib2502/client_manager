import { describe, expect, it } from "vitest";
import { dealBaseSchema, dealInputSchema, expenseInputSchema } from "./deal";
import { vehicleInputSchema } from "./schemas";

describe("vehicle registration placeholders", () => {
  it("keeps 'NEW ...' text as a note and never as a registration number", () => {
    expect(vehicleInputSchema.parse({ regNo: "NEW MUMBAI MH 47" })).toEqual({
      regNote: "NEW MUMBAI MH 47",
    });
    expect(vehicleInputSchema.parse({ regNo: "  new vasai mh 48 " })).toEqual({
      regNote: "new vasai mh 48",
    });
  });
  it("normalizes real registration numbers and ignores blanks", () => {
    expect(vehicleInputSchema.parse({ regNo: "mh 04 kd-6738" })).toEqual({ regNo: "MH04KD6738" });
    expect(vehicleInputSchema.parse({ regNo: "" })).toEqual({});
    expect(vehicleInputSchema.parse({})).toEqual({});
  });
});

describe("dealInputSchema", () => {
  it("needs a vehicle identified by registration number or make/model", () => {
    expect(dealInputSchema.safeParse({}).success).toBe(false);
    expect(dealInputSchema.safeParse({ vehicle: {} }).success).toBe(false);
    expect(dealInputSchema.safeParse({ vehicle: { fuel: "Petrol" } }).success).toBe(false);
    expect(dealInputSchema.safeParse({ vehicle: { regNo: "", makeModel: "  " } }).success).toBe(
      false,
    );
    expect(dealInputSchema.safeParse({ vehicle: { makeModel: "Activa" } }).success).toBe(true);
    expect(dealInputSchema.safeParse({ vehicle: { regNo: "MH01AA0001" } }).success).toBe(true);
    expect(dealInputSchema.safeParse({ vehicle: { regNo: "NEW MUMBAI MH 47" } }).success).toBe(
      true,
    );
  });

  it("reports the missing vehicle against the vehicle field with a helpful message", () => {
    const r = dealInputSchema.safeParse({ vehicle: {} });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]!.path[0]).toBe("vehicle");
      expect(r.error.issues[0]!.message).toMatch(/registration number or make/i);
    }
  });

  it("accepts a bare vehicle and defaults nothing else", () => {
    const r = dealInputSchema.parse({ vehicle: { makeModel: "Activa" } });
    expect(r.status).toBeUndefined();
    expect(r.buyPrice).toBeUndefined();
  });

  it("validates prices, dates, status and phone numbers", () => {
    const ok = { vehicle: { makeModel: "Activa" } };
    expect(dealInputSchema.safeParse({ ...ok, buyPrice: -1 }).success).toBe(false);
    expect(dealInputSchema.safeParse({ ...ok, sellPrice: 10000000000 }).success).toBe(false);
    expect(dealInputSchema.safeParse({ ...ok, buyPrice: "45000.5", sellPrice: "" }).success).toBe(
      true,
    );
    expect(dealInputSchema.safeParse({ ...ok, buyDate: "2026-02-30" }).success).toBe(false);
    expect(dealInputSchema.safeParse({ ...ok, sellDate: "2026-02-28" }).success).toBe(true);
    expect(dealInputSchema.safeParse({ ...ok, status: "sold" }).success).toBe(true);
    expect(dealInputSchema.safeParse({ ...ok, status: "maybe" }).success).toBe(false);
    expect(dealInputSchema.safeParse({ ...ok, buyerMobile: "12" }).success).toBe(false);
    expect(dealInputSchema.parse({ ...ok, sellerMobile: "98207 32667" }).sellerMobile).toBe(
      "9820732667",
    );
  });

  it("treats empty optional strings as not given", () => {
    const r = dealInputSchema.parse({
      vehicle: { makeModel: "A" },
      notes: "",
      sellerName: "  ",
      buyDate: "",
    });
    expect(r.notes).toBeUndefined();
    expect(r.sellerName).toBeUndefined();
    expect(r.buyDate).toBeUndefined();
  });

  it("the base schema allows a partial vehicle for edits", () => {
    expect(dealBaseSchema.partial().safeParse({ vehicle: { fuel: "Diesel" } }).success).toBe(true);
    expect(dealBaseSchema.partial().safeParse({}).success).toBe(true);
  });
});

describe("expenseInputSchema", () => {
  it("requires an amount of zero or more", () => {
    expect(expenseInputSchema.safeParse({}).success).toBe(false);
    expect(expenseInputSchema.safeParse({ amount: "" }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ amount: "abc" }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ amount: -5 }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ amount: 10000000000 }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ amount: 0 }).success).toBe(true);
  });
  it("accepts numbers and numeric text, with optional date, category and note", () => {
    expect(expenseInputSchema.parse({ amount: "250.5" }).amount).toBe(250.5);
    const r = expenseInputSchema.parse({
      amount: 100,
      date: "2026-11-20",
      category: "Paint",
      note: "front bumper",
    });
    expect(r).toEqual({ amount: 100, date: "2026-11-20", category: "Paint", note: "front bumper" });
    expect(expenseInputSchema.safeParse({ amount: 1, date: "2026-13-01" }).success).toBe(false);
  });
});
