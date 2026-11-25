import { describe, expect, it, vi } from "vitest";
import { addFollowUp, deletePolicy, listPolicies, renewPolicy, restorePolicy } from "./policiesApi";

const spy = (status = 200, body: unknown = { items: [], total: 0 }) =>
  vi.fn(async (url: string, init?: RequestInit) => {
    void url;
    void init;
    return status === 204
      ? new Response(null, { status })
      : new Response(JSON.stringify(body), { status });
  });
const as = (f: ReturnType<typeof spy>) => f as unknown as typeof fetch;
const contentType = (init?: RequestInit) => new Headers(init?.headers).get("content-type");

describe("listPolicies", () => {
  it("builds the query string, encoded, in a stable order, omitting empties", async () => {
    const f = spy();
    await listPolicies(
      { q: "a&b c", status: "promised", due: "soon", clientId: "c1", page: 3 },
      as(f),
    );
    expect(f.mock.calls[0]![0]).toBe(
      "/api/policies?q=a%26b+c&status=promised&due=soon&clientId=c1&page=3",
    );
    const g = spy();
    await listPolicies({ q: "", page: 1 }, as(g));
    expect(g.mock.calls[0]![0]).toBe("/api/policies");
  });
});

describe("requests without a body", () => {
  it("DELETE, restore and renew send no Content-Type (the server rejects empty JSON bodies)", async () => {
    const d = spy(204);
    await deletePolicy("p1", as(d));
    expect(d.mock.calls[0]![1]?.method).toBe("DELETE");
    expect(contentType(d.mock.calls[0]![1])).toBeNull();

    const r = spy(200, { id: "p1" });
    await restorePolicy("p1", as(r));
    expect(contentType(r.mock.calls[0]![1])).toBeNull();

    const n = spy(201, { id: "p2" });
    await renewPolicy("p1", undefined, as(n));
    expect(n.mock.calls[0]![0]).toBe("/api/policies/p1/renew");
    expect(contentType(n.mock.calls[0]![1])).toBeNull();
  });

  it("requests with a body send JSON", async () => {
    const f = spy(201, { id: "f1" });
    await addFollowUp("p1", { note: "hi", outcome: "promised" }, as(f));
    expect(f.mock.calls[0]![0]).toBe("/api/policies/p1/follow-ups");
    expect(contentType(f.mock.calls[0]![1])).toBe("application/json");
    expect(JSON.parse(String(f.mock.calls[0]![1]?.body))).toEqual({
      note: "hi",
      outcome: "promised",
    });
  });
});
