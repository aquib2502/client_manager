import { describe, expect, it, vi } from "vitest";
import { ApiError, createClient, deleteClient, listClients, restoreClient } from "./clientsApi";

const json = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("listClients", () => {
  it("builds the query string with the search term URL-encoded", async () => {
    const fetcher = vi.fn(async (url: string) => {
      void url;
      return new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 });
    });
    await listClients({ q: "a&b c", page: 2 }, fetcher as unknown as typeof fetch);
    expect(fetcher.mock.calls[0]![0]).toBe("/api/clients?q=a%26b+c&page=2");
  });

  it("omits empty parameters", async () => {
    const fetcher = vi.fn(async (url: string) => {
      void url;
      return new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 });
    });
    await listClients({}, fetcher as unknown as typeof fetch);
    expect(fetcher.mock.calls[0]![0]).toBe("/api/clients");
  });

  it("returns items and total", async () => {
    const res = await listClients({}, json(200, { items: [{ id: "1", name: "A" }], total: 1 }));
    expect(res.total).toBe(1);
    expect(res.items[0]!.name).toBe("A");
  });
});

describe("errors", () => {
  it("maps a validation error to ApiError with field messages", async () => {
    const body = {
      error: { code: "validation_error", message: "bad", fields: { name: "Name is required" } },
    };
    await expect(createClient({ name: "" }, json(400, body))).rejects.toMatchObject({
      status: 400,
      code: "validation_error",
      fields: { name: "Name is required" },
    });
  });

  it("turns an HTML 502 into a readable ApiError, not a JSON parse crash", async () => {
    const html = (async () =>
      new Response("<html>bad gateway</html>", { status: 502 })) as unknown as typeof fetch;
    const err = await listClients({}, html).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toMatch(/server/i);
  });

  it("turns a network failure into the friendly connection message", async () => {
    const boom = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    await expect(listClients({}, boom)).rejects.toThrow(
      "Can't reach the server. Check your connection.",
    );
  });

  it("deleteClient accepts an empty 204 body", async () => {
    const empty = (async () => new Response(null, { status: 204 })) as unknown as typeof fetch;
    await expect(deleteClient("id-1", empty)).resolves.toBeUndefined();
  });
});

describe("requests without a body", () => {
  const spy = () =>
    vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return new Response(null, { status: 204 });
    });
  const contentType = (init?: RequestInit) => new Headers(init?.headers).get("content-type");

  it("DELETE sends no Content-Type (the server rejects an empty JSON body with 400)", async () => {
    const fetcher = spy();
    await deleteClient("id-1", fetcher as unknown as typeof fetch);
    expect(fetcher.mock.calls[0]![1]?.method).toBe("DELETE");
    expect(contentType(fetcher.mock.calls[0]![1])).toBeNull();
  });

  it("restore (POST without a body) sends no Content-Type", async () => {
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return new Response(JSON.stringify({ id: "id-1" }), { status: 200 });
    });
    await restoreClient("id-1", fetcher as unknown as typeof fetch);
    expect(contentType(fetcher.mock.calls[0]![1])).toBeNull();
  });

  it("requests with a body still send JSON", async () => {
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return new Response(JSON.stringify({ id: "1" }), { status: 201 });
    });
    await createClient({ name: "A" }, fetcher as unknown as typeof fetch);
    expect(contentType(fetcher.mock.calls[0]![1])).toBe("application/json");
  });
});
