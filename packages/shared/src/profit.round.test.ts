import { expect, it } from "vitest";
import { calcProfit } from "./profit";

it("returns exact 2-decimal money, free of floating-point noise", () => {
  expect(calcProfit({ sellPrice: 260000.3, buyPrice: 200000.1, expenses: [0.2] })).toBe(60000);
  expect(calcProfit({ sellPrice: 100.1, buyPrice: 100, expenses: [0.1] })).toBe(0);
});
