import { describe, expect, it } from "vitest";
import { getHealthLabel } from "./health";

const json = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("getHealthLabel", () => {
  it("says Connected on 200 ok", async () => {
    expect(await getHealthLabel(json(200, { ok: true, db: "up" }))).toBe("Connected");
  });
  it("says Database down on 503", async () => {
    expect(await getHealthLabel(json(503, { ok: false, db: "down" }))).toBe("Database down");
  });
  it("says API unreachable when fetch throws", async () => {
    const boom = (async () => {
      throw new Error("network");
    }) as unknown as typeof fetch;
    expect(await getHealthLabel(boom)).toBe("API unreachable");
  });
  it("says API unreachable on a non-JSON 200", async () => {
    const html = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
    expect(await getHealthLabel(html)).toBe("API unreachable");
  });
});
