import { describe, expect, it } from "vitest";
import { mondayOf, periodLabel, presetRange, rangeText } from "./period";

// Thursday 27 Nov 2026
const TODAY = "2026-11-27";

describe("presetRange", () => {
  it("covers today and yesterday", () => {
    expect(presetRange("today", TODAY)).toEqual({ key: "today", from: TODAY, to: TODAY });
    expect(presetRange("yesterday", TODAY)).toMatchObject({ from: "2026-11-26", to: "2026-11-26" });
  });

  it("starts weeks on Monday", () => {
    expect(mondayOf("2026-11-27")).toBe("2026-11-23");
    expect(mondayOf("2026-11-23")).toBe("2026-11-23");
    expect(mondayOf("2026-11-29")).toBe("2026-11-23"); // Sunday belongs to the week before
    expect(presetRange("thisWeek", TODAY)).toMatchObject({ from: "2026-11-23", to: TODAY });
    expect(presetRange("lastWeek", TODAY)).toMatchObject({ from: "2026-11-16", to: "2026-11-22" });
  });

  it("handles months, including across a year", () => {
    expect(presetRange("thisMonth", TODAY)).toMatchObject({ from: "2026-11-01", to: TODAY });
    expect(presetRange("lastMonth", TODAY)).toMatchObject({ from: "2026-10-01", to: "2026-10-31" });
    expect(presetRange("lastMonth", "2027-01-15")).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(presetRange("lastMonth", "2028-03-10")).toMatchObject({
      from: "2028-02-01",
      to: "2028-02-29",
    });
  });
});

describe("labels", () => {
  it("names presets and writes custom ranges out", () => {
    expect(periodLabel(presetRange("thisWeek", TODAY))).toBe("This week");
    expect(periodLabel({ key: "custom", from: "2026-11-03", to: "2026-11-09" })).toBe(
      "3 Nov - 9 Nov 2026",
    );
    expect(rangeText({ from: "2025-12-20", to: "2026-01-05" })).toBe("20 Dec 2025 - 5 Jan 2026");
    expect(rangeText({ from: TODAY, to: TODAY })).toBe("27 Nov 2026");
  });
});
