import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./clientsApi";
import { commitImport, previewImport } from "./importApi";

const report = {
  dryRun: true,
  totalRows: 2,
  created: { clients: 2, vehicles: 2, policies: 2 },
  updated: { policies: 0 },
  unchanged: 0,
  skipped: [],
  warnings: [],
  ignoredColumns: [],
  notes: [],
};
const file = () => new File([new Uint8Array([80, 75, 3, 4])], "policies.xlsx");

describe("import api", () => {
  it("posts the file as multipart form data and lets the browser set the Content-Type", async () => {
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      void url;
      void init;
      return new Response(JSON.stringify(report), { status: 200 });
    });
    const result = await previewImport(file(), fetcher as unknown as typeof fetch);
    expect(result.created.policies).toBe(2);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("/api/import/preview");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("file")).toBeInstanceOf(File);
    expect(new Headers(init?.headers).get("content-type")).toBeNull();
  });

  it("commit uses the commit URL", async () => {
    const fetcher = vi.fn(async (url: string) => {
      void url;
      return new Response(JSON.stringify({ ...report, dryRun: false }), { status: 200 });
    });
    await commitImport(file(), fetcher as unknown as typeof fetch);
    expect(fetcher.mock.calls[0]![0]).toBe("/api/import/commit");
  });

  it("shows the server's message for a bad file", async () => {
    const body = { error: { code: "bad_file", message: "This is not an Excel (.xlsx) file" } };
    const fetcher = (async () =>
      new Response(JSON.stringify(body), { status: 400 })) as unknown as typeof fetch;
    const err = await previewImport(file(), fetcher).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toBe("This is not an Excel (.xlsx) file");
  });
});
