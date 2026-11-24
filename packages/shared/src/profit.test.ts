import { describe, expect, it } from "vitest";
import { calcProfit } from "./profit";

describe("calcProfit", () => {
  it("subtracts buy price and all expenses from sell price", () => {
    expect(calcProfit({ sellPrice: 260000, buyPrice: 200000, expenses: [15000, 7000, 3000] })).toBe(
      35000,
    );
  });
  it("works with no expenses", () => {
    expect(calcProfit({ sellPrice: 90000, buyPrice: 70000, expenses: [] })).toBe(20000);
  });
  it("returns null when not sold yet", () => {
    expect(calcProfit({ sellPrice: null, buyPrice: 70000, expenses: [1000] })).toBeNull();
  });
  it("returns null when buy price unknown", () => {
    expect(calcProfit({ sellPrice: 90000, buyPrice: null, expenses: [] })).toBeNull();
  });
});
