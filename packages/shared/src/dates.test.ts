import { describe, expect, it } from "vitest";
import { addDays, addYearsClamped, daysBetween, isValidDay, renewalDates, todayIso } from "./dates";

describe("isValidDay", () => {
  it("accepts only real YYYY-MM-DD dates", () => {
    expect(isValidDay("2026-02-28")).toBe(true);
    expect(isValidDay("2024-02-29")).toBe(true);
    expect(isValidDay("2026-02-30")).toBe(false);
    expect(isValidDay("2026-02-29")).toBe(false);
    expect(isValidDay("26-1-1")).toBe(false);
    expect(isValidDay("2026-1-01")).toBe(false);
    expect(isValidDay("2026-01-01T00:00:00Z")).toBe(false);
    expect(isValidDay("")).toBe(false);
  });
});

describe("addDays", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("addYearsClamped", () => {
  it("keeps the day, clamping Feb 29 to Feb 28 in a non-leap year", () => {
    expect(addYearsClamped("2026-01-02", 1)).toBe("2027-01-02");
    expect(addYearsClamped("2024-02-29", 1)).toBe("2025-02-28");
    expect(addYearsClamped("2024-02-29", 4)).toBe("2028-02-29");
  });
});

describe("todayIso", () => {
  it("gives the calendar day in the requested time zone", () => {
    const evening = new Date("2026-11-25T20:00:00Z");
    expect(todayIso(evening, "UTC")).toBe("2026-11-25");
    expect(todayIso(evening, "Asia/Kolkata")).toBe("2026-11-26"); // 01:30 IST the next morning
    expect(todayIso(evening, "America/Los_Angeles")).toBe("2026-11-25");
    expect(todayIso(new Date("2026-11-25T23:59:59Z"), "UTC")).toBe("2026-11-25");
  });
});

describe("renewalDates", () => {
  it("starts the day after the old end and ends one year after it", () => {
    expect(renewalDates({ endDate: "2026-01-02" })).toEqual({
      startDate: "2026-01-03",
      endDate: "2027-01-02",
      dueDate: "2027-01-02",
    });
  });
  it("handles a Feb 29 end date", () => {
    expect(renewalDates({ endDate: "2024-02-29" })?.endDate).toBe("2025-02-28");
  });
  it("falls back to the due date when there is no end date", () => {
    expect(renewalDates({ endDate: null, dueDate: "2026-03-10" })?.endDate).toBe("2027-03-10");
  });
  it("returns null when both dates are missing", () => {
    expect(renewalDates({})).toBeNull();
    expect(renewalDates({ endDate: null, dueDate: null })).toBeNull();
  });
});

describe("daysBetween", () => {
  it("counts whole days, negative when going back, across leap days and year ends", () => {
    expect(daysBetween("2026-11-25", "2026-11-25")).toBe(0);
    expect(daysBetween("2026-11-25", "2026-12-25")).toBe(30);
    expect(daysBetween("2026-11-25", "2026-11-24")).toBe(-1);
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
});
