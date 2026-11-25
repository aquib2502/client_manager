import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { NIL_UUID, authedApp, wipeBusinessData } from "./helpers";

const NOW = new Date("2026-11-25T10:00:00Z");

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];
let policyId: string;

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
beforeEach(async () => {
  await wipeBusinessData();
  const client = await prisma.client.create({ data: { name: "Salman" } });
  const res = await app.inject({
    method: "POST",
    url: "/api/policies",
    payload: { clientId: client.id, dueDate: "2026-12-01" },
    cookies,
  });
  policyId = res.json().id;
});
afterAll(() => prisma.$disconnect());

const add = (payload: Record<string, unknown>, id = policyId) =>
  app.inject({ method: "POST", url: `/api/policies/${id}/follow-ups`, payload, cookies });
const status = async () =>
  (await app.inject({ method: "GET", url: `/api/policies/${policyId}`, cookies })).json()
    .renewalStatus;

describe("adding a follow-up", () => {
  it("works with only a date, and with an empty body (date defaults to today)", async () => {
    const a = await add({ date: "2026-11-20" });
    expect(a.statusCode).toBe(201);
    expect(a.json()).toMatchObject({
      date: "2026-11-20",
      note: null,
      outcome: null,
      nextReminderDate: null,
    });
    const b = await add({});
    expect(b.statusCode).toBe(201);
    expect(b.json().date).toBe("2026-11-25");
  });

  it("stores note, outcome and next reminder", async () => {
    const res = await add({
      date: "2026-11-25",
      note: "Will renew next week",
      outcome: "promised",
      nextReminderDate: "2026-12-02",
    });
    expect(res.json()).toMatchObject({
      note: "Will renew next week",
      outcome: "promised",
      nextReminderDate: "2026-12-02",
    });
  });

  it("rejects a reminder before the follow-up date with a field error", async () => {
    const res = await add({ date: "2026-11-25", nextReminderDate: "2026-11-24" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields.nextReminderDate).toBeTruthy();
  });

  it("rejects an unknown outcome", async () => {
    expect((await add({ outcome: "ghosted" })).statusCode).toBe(400);
  });

  it("sets the policy status from the outcome", async () => {
    await add({ outcome: "promised" });
    expect(await status()).toBe("promised");
    await add({ outcome: "no_answer" });
    expect(await status()).toBe("follow_up");
    await add({ outcome: "renewed" });
    expect(await status()).toBe("renewed");
    await add({ outcome: "lost" });
    expect(await status()).toBe("lost");
    await add({ note: "just a note" });
    expect(await status()).toBe("follow_up");
  });

  it("keeps a manual status edit until the next follow-up changes it", async () => {
    await app.inject({
      method: "PATCH",
      url: `/api/policies/${policyId}`,
      payload: { renewalStatus: "lost" },
      cookies,
    });
    expect(await status()).toBe("lost");
    await add({ outcome: "promised" });
    expect(await status()).toBe("promised");
  });
});

describe("review fixes", () => {
  it("dates a follow-up with the app time zone's day (20:00 UTC is already tomorrow in India)", async () => {
    const late = await authedApp({ now: () => new Date("2026-11-25T20:00:00Z") });
    const res = await late.app.inject({
      method: "POST",
      url: `/api/policies/${policyId}/follow-ups`,
      payload: {},
      cookies: late.cookies,
    });
    expect(res.json().date).toBe("2026-11-26");
  });
  it("does not re-open a policy that already has a live renewal", async () => {
    await app.inject({ method: "POST", url: `/api/policies/${policyId}/renew`, cookies });
    expect(await status()).toBe("renewed");
    await add({ note: "just a note after renewal" });
    expect(await status()).toBe("renewed");
    await add({ outcome: "no_answer" });
    expect(await status()).toBe("renewed");
  });
});

describe("listing and editing", () => {
  it("lists newest first (by date, then creation)", async () => {
    await add({ date: "2026-11-01", note: "first" });
    await add({ date: "2026-11-20", note: "latest" });
    await add({ date: "2026-11-10", note: "middle" });
    const items = (
      await app.inject({ method: "GET", url: `/api/policies/${policyId}/follow-ups`, cookies })
    ).json().items;
    expect(items.map((i: { note: string }) => i.note)).toEqual(["latest", "middle", "first"]);
  });

  it("edits a follow-up, can clear fields, and re-checks the reminder rule; status is untouched", async () => {
    const f = (
      await add({
        date: "2026-11-20",
        note: "x",
        outcome: "promised",
        nextReminderDate: "2026-11-27",
      })
    ).json();
    expect(await status()).toBe("promised");
    const url = `/api/policies/${policyId}/follow-ups/${f.id}`;
    const ok = await app.inject({
      method: "PATCH",
      url,
      payload: { note: "", nextReminderDate: "" },
      cookies,
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ note: null, nextReminderDate: null, outcome: "promised" });
    const bad = await app.inject({
      method: "PATCH",
      url,
      payload: { nextReminderDate: "2026-11-01" },
      cookies,
    });
    expect(bad.statusCode).toBe(400);
    expect(await status()).toBe("promised");
  });

  it("deletes a follow-up without changing the policy status", async () => {
    const f = (await add({ outcome: "lost" })).json();
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/policies/${policyId}/follow-ups/${f.id}`,
          cookies,
        })
      ).statusCode,
    ).toBe(204);
    expect(await status()).toBe("lost");
    const items = (
      await app.inject({ method: "GET", url: `/api/policies/${policyId}/follow-ups`, cookies })
    ).json().items;
    expect(items).toHaveLength(0);
  });
});

describe("errors and auth", () => {
  it("returns 404 for follow-ups of an unknown, deleted or non-uuid policy", async () => {
    await app.inject({ method: "DELETE", url: `/api/policies/${policyId}`, cookies });
    for (const id of [NIL_UUID, policyId, "nope"]) {
      expect((await add({}, id)).statusCode, id).toBe(404);
      expect(
        (await app.inject({ method: "GET", url: `/api/policies/${id}/follow-ups`, cookies }))
          .statusCode,
        id,
      ).toBe(404);
    }
  });
  it("returns 404 for an unknown follow-up id", async () => {
    for (const method of ["PATCH", "DELETE"] as const) {
      const res = await app.inject({
        method,
        url: `/api/policies/${policyId}/follow-ups/${NIL_UUID}`,
        payload: method === "PATCH" ? { note: "x" } : undefined,
        cookies,
      });
      expect(res.statusCode, method).toBe(404);
    }
  });
  it("requires a session", async () => {
    expect(
      (await app.inject({ method: "GET", url: `/api/policies/${policyId}/follow-ups` })).statusCode,
    ).toBe(401);
  });
});
