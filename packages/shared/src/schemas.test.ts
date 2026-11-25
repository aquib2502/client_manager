import { describe, expect, it } from "vitest";
import { clientInputSchema, vehicleInputSchema } from "./schemas";

describe("clientInputSchema", () => {
  it("requires a name", () => {
    expect(clientInputSchema.safeParse({}).success).toBe(false);
    expect(clientInputSchema.safeParse({ name: "" }).success).toBe(false);
    expect(clientInputSchema.safeParse({ name: "   " }).success).toBe(false);
  });
  it("rejects names over 200 characters", () => {
    expect(clientInputSchema.safeParse({ name: "a".repeat(201) }).success).toBe(false);
    expect(clientInputSchema.safeParse({ name: "a".repeat(200) }).success).toBe(true);
  });
  it("turns empty optional strings into undefined", () => {
    const r = clientInputSchema.parse({ name: " A ", mobile: "", email: "", notes: "" });
    expect(r).toEqual({ name: "A" });
  });
  it("normalizes the mobile number", () => {
    expect(clientInputSchema.parse({ name: "A", mobile: "98207 32667" }).mobile).toBe("9820732667");
  });
  it("rejects a mobile with fewer than 7 or more than 15 digits", () => {
    expect(clientInputSchema.safeParse({ name: "A", mobile: "12" }).success).toBe(false);
    expect(clientInputSchema.safeParse({ name: "A", mobile: "1".repeat(16) }).success).toBe(false);
  });
  it("rejects a malformed email", () => {
    expect(clientInputSchema.safeParse({ name: "A", email: "not-an-email" }).success).toBe(false);
    expect(clientInputSchema.safeParse({ name: "A", email: "a@b.co" }).success).toBe(true);
  });
  it("accepts emoji and non-latin names", () => {
    expect(clientInputSchema.safeParse({ name: "Ravi \u{1F697} रावी" }).success).toBe(true);
  });
});

describe("vehicleInputSchema", () => {
  it("accepts an empty object and normalizes the reg no", () => {
    expect(vehicleInputSchema.parse({})).toEqual({});
    expect(vehicleInputSchema.parse({ regNo: "mh 04 kd-6738" }).regNo).toBe("MH04KD6738");
  });
  it("turns an empty reg no into undefined", () => {
    expect(vehicleInputSchema.parse({ regNo: "" }).regNo).toBeUndefined();
  });
});
