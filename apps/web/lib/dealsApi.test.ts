import { describe, expect, it, vi } from "vitest";
import {
  addExpense,
  deleteAttachment,
  deleteDeal,
  listDeals,
  restoreDeal,
  updateExpense,
  uploadAttachment,
} from "./dealsApi";

const ok = (body: unknown = {}, status = 200) =>
  vi.fn(async () => new Response(status === 204 ? null : JSON.stringify(body), { status }));
const call = (f: ReturnType<typeof ok>) => f.mock.calls[0] as unknown as [string, RequestInit];

describe("dealsApi", () => {
  it("builds the list query and leaves out what is empty", async () => {
    const f = ok({ items: [], total: 0 });
    await listDeals({ status: "sold", q: "a&b c", page: 2 }, f as unknown as typeof fetch);
    expect(call(f)[0]).toBe("/api/deals?status=sold&q=a%26b+c&page=2");
    const g = ok({ items: [], total: 0 });
    await listDeals({ q: "", page: 1 }, g as unknown as typeof fetch);
    expect(call(g)[0]).toBe("/api/deals");
  });

  it("sends no content type on requests without a body", async () => {
    for (const run of [
      (f: typeof fetch) => deleteDeal("a/b", f),
      (f: typeof fetch) => restoreDeal("a/b", f),
      (f: typeof fetch) => deleteAttachment("a/b", f),
    ]) {
      const f = ok({}, 204);
      await run(f as unknown as typeof fetch);
      expect(call(f)[0]).toContain("a%2Fb");
      expect(call(f)[1].headers).toBeUndefined();
      expect(call(f)[1].body).toBeUndefined();
    }
  });

  it("sends expenses as JSON to the right deal", async () => {
    const f = ok();
    await addExpense("d1", { amount: "5" }, f as unknown as typeof fetch);
    expect(call(f)[0]).toBe("/api/deals/d1/expenses");
    expect(call(f)[1].body).toBe('{"amount":"5"}');
    const g = ok();
    await updateExpense("d1", "e1", { note: "x" }, g as unknown as typeof fetch);
    expect([call(g)[0], call(g)[1].method]).toEqual(["/api/deals/d1/expenses/e1", "PATCH"]);
  });

  it("uploads a file as form data and lets the browser set the content type", async () => {
    const f = ok({ id: "x" }, 201);
    await uploadAttachment("d1", new File(["x"], "a.jpg"), f as unknown as typeof fetch);
    expect(call(f)[0]).toBe("/api/deals/d1/attachments");
    expect(call(f)[1].headers).toBeUndefined();
    expect((call(f)[1].body as FormData).get("file")).toBeInstanceOf(File);
  });
});
