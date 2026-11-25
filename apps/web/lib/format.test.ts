import { expect, it } from "vitest";
import { formatMoney } from "./format";

it("formats rupees with Indian digit grouping and no needless decimals", () => {
  expect(formatMoney(20961)).toBe("Rs 20,961");
  expect(formatMoney(123456)).toBe("Rs 1,23,456");
  expect(formatMoney(20961.5)).toBe("Rs 20,961.5");
  expect(formatMoney(0)).toBe("Rs 0");
});

it("shows a dash for missing amounts", () => {
  expect(formatMoney(null)).toBe("-");
});
