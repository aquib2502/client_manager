import { describe, expect, it, vi } from "vitest";
import { getToday } from "./todayApi";

const sample = {
  today: "2026-11-25",
  windowDays: 30,
  counts: { reminders: 0, overdue: 0, dueSoon: 0 },
  truncated: { overdue: false, dueSoon: false },
  reminders: [],
  overdue: [],
  dueSoon: [],
};

describe("getToday", () => {
  it("calls /api/today and returns the body", async () => {
    const fetcher = vi.fn(async (url: string) => {
      void url;
      return new Response(JSON.stringify(sample), { status: 200 });
    });
    const data = await getToday(fetcher as unknown as typeof fetch);
    expect(fetcher.mock.calls[0]![0]).toBe("/api/today");
    expect(data.today).toBe("2026-11-25");
  });

  it("turns a server error into a readable message", async () => {
    const html = (async () => new Response("<html>", { status: 502 })) as unknown as typeof fetch;
    await expect(getToday(html)).rejects.toThrow(/server/i);
  });

  it("turns a network failure into the friendly connection message", async () => {
    const boom = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    await expect(getToday(boom)).rejects.toThrow("Can't reach the server. Check your connection.");
  });
});
