import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { NIL_UUID, authedApp, wipeBusinessData } from "./helpers";

// Fixed calendar day for every test: 2026-11-25
const NOW = new Date("2026-11-25T10:00:00Z");

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];
let clientId: string;

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
beforeEach(async () => {
  await wipeBusinessData();
  clientId = (await prisma.client.create({ data: { name: "Salman Patel", mobile: "9820732667" } }))
    .id;
});
afterAll(() => prisma.$disconnect());

const post = (payload: Record<string, unknown>) =>
  app.inject({ method: "POST", url: "/api/policies", payload: { clientId, ...payload }, cookies });
const get = (url: string) => app.inject({ method: "GET", url, cookies });
const mk = async (payload: Record<string, unknown>) => (await post(payload)).json();

describe("create", () => {
  it("saves with only a client and a due date", async () => {
    const res = await post({ dueDate: "2026-12-01" });
    expect(res.statusCode).toBe(201);
    const p = res.json();
    expect(p).toMatchObject({ dueDate: "2026-12-01", renewalStatus: "follow_up", vehicle: null });
    expect(p.client).toMatchObject({ id: clientId, name: "Salman Patel", deleted: false });
  });
  it("rejects a missing, impossible or badly formatted due date with a field error", async () => {
    for (const dueDate of [undefined, "2026-02-30", "01/12/2026", ""]) {
      const res = await post({ dueDate });
      expect(res.statusCode, String(dueDate)).toBe(400);
      expect(res.json().error.fields.dueDate).toBeTruthy();
    }
  });
  it("rejects an unknown or deleted client with a field error", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/policies",
      payload: { clientId: NIL_UUID, dueDate: "2026-12-01" },
      cookies,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields.clientId).toBeTruthy();
    await prisma.client.update({ where: { id: clientId }, data: { deletedAt: new Date() } });
    expect((await post({ dueDate: "2026-12-01" })).statusCode).toBe(400);
  });
  it("stores money as numbers and dates as plain days", async () => {
    const p = (
      await post({
        dueDate: "2026-12-01",
        startDate: "2025-12-02",
        endDate: "2026-12-01",
        grossPremium: 20961.5,
        ncbPercent: 45,
      })
    ).json();
    expect(p).toMatchObject({
      startDate: "2025-12-02",
      endDate: "2026-12-01",
      grossPremium: 20961.5,
      ncbPercent: 45,
    });
  });
});

describe("policy number", () => {
  it("returns 409 with the existing id for a duplicate", async () => {
    const first = await mk({ dueDate: "2026-12-01", policyNo: "P-1" });
    const res = await post({ dueDate: "2026-12-02", policyNo: "P-1" });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({ code: "duplicate_policy_no", existingId: first.id });
  });
  it("allows many policies with no policy number", async () => {
    expect((await post({ dueDate: "2026-12-01" })).statusCode).toBe(201);
    expect((await post({ dueDate: "2026-12-02", policyNo: "" })).statusCode).toBe(201);
    expect((await post({ dueDate: "2026-12-03" })).statusCode).toBe(201);
  });
  it("returns 409 when an edit changes to another policy's number", async () => {
    await mk({ dueDate: "2026-12-01", policyNo: "P-1" });
    const other = await mk({ dueDate: "2026-12-02", policyNo: "P-2" });
    const res = await app.inject({
      method: "PATCH",
      url: `/api/policies/${other.id}`,
      payload: { policyNo: "P-1" },
      cookies,
    });
    expect(res.statusCode).toBe(409);
  });
});

describe("inline vehicle", () => {
  it("reuses the vehicle that has the same registration number in any format", async () => {
    const v = await prisma.vehicle.create({ data: { regNo: "MH04KD6738", makeModel: "Creta" } });
    const p = await mk({ dueDate: "2026-12-01", vehicle: { regNo: "mh 04 kd-6738" } });
    expect(p.vehicle.id).toBe(v.id);
    expect(await prisma.vehicle.count()).toBe(1);
  });
  it("creates a new vehicle for a new registration number", async () => {
    const p = await mk({
      dueDate: "2026-12-01",
      vehicle: { regNo: "mh 01 aa 0001", makeModel: "Swift" },
    });
    expect(p.vehicle).toMatchObject({ regNo: "MH01AA0001", makeModel: "Swift" });
  });
  it("creates a vehicle from make/model alone, and none for an empty vehicle object", async () => {
    expect(
      (await mk({ dueDate: "2026-12-01", vehicle: { makeModel: "Activa" } })).vehicle.makeModel,
    ).toBe("Activa");
    expect((await mk({ dueDate: "2026-12-01", vehicle: {} })).vehicle).toBeNull();
    expect((await mk({ dueDate: "2026-12-01", vehicle: { regNo: "" } })).vehicle).toBeNull();
  });
});

describe("vehicle edits", () => {
  it("accepts vehicle: null on create, and removes the vehicle on edit", async () => {
    const none = await post({ dueDate: "2026-12-01", vehicle: null });
    expect(none.statusCode).toBe(201);
    expect(none.json().vehicle).toBeNull();
    const p = await mk({ dueDate: "2026-12-01", vehicle: { regNo: "MH04KD6738" } });
    const res = await app.inject({
      method: "PATCH",
      url: `/api/policies/${p.id}`,
      payload: { vehicle: null },
      cookies,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().vehicle).toBeNull();
  });
  it("updates the make/model of the vehicle found by registration number", async () => {
    await mk({ dueDate: "2026-12-01", vehicle: { regNo: "MH04KD6738", makeModel: "CRETA" } });
    const second = await mk({
      dueDate: "2027-01-01",
      vehicle: { regNo: "mh 04 kd 6738", makeModel: "CRETA SX" },
    });
    expect(second.vehicle.makeModel).toBe("CRETA SX");
    expect(await prisma.vehicle.count()).toBe(1);
  });
  it("editing make/model on a policy whose vehicle has no reg no updates that vehicle (no orphans)", async () => {
    const p = await mk({ dueDate: "2026-12-01", vehicle: { makeModel: "Activa" } });
    for (const makeModel of ["Activa 6G", "Activa 125"]) {
      const res = await app.inject({
        method: "PATCH",
        url: `/api/policies/${p.id}`,
        payload: { vehicle: { makeModel } },
        cookies,
      });
      expect(res.json().vehicle).toMatchObject({ id: p.vehicle.id, makeModel });
    }
    expect(await prisma.vehicle.count()).toBe(1);
  });
});

describe("registration arrives later", () => {
  it("typing the real reg no on a policy whose car had none fills that car in (no orphan), and clears the placeholder", async () => {
    const v = await prisma.vehicle.create({
      data: { regNote: "NEW MUMBAI MH 47", makeModel: "SWIFT" },
    });
    const p = await mk({ dueDate: "2026-12-01" });
    await prisma.policy.update({ where: { id: p.id }, data: { vehicleId: v.id } });
    const res = await app.inject({
      method: "PATCH",
      url: `/api/policies/${p.id}`,
      payload: { vehicle: { regNo: "mh 47 ab 1234" } },
      cookies,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().vehicle).toMatchObject({
      id: v.id,
      regNo: "MH47AB1234",
      regNote: null,
      makeModel: "SWIFT",
    });
    expect(await prisma.vehicle.count()).toBe(1);
  });
  it("shows the placeholder text in the vehicle of the policy", async () => {
    const v = await prisma.vehicle.create({ data: { regNote: "NEW VASAI MH 48" } });
    const p = await mk({ dueDate: "2026-12-01" });
    await prisma.policy.update({ where: { id: p.id }, data: { vehicleId: v.id } });
    const got = (await get(`/api/policies/${p.id}`)).json();
    expect(got.vehicle).toMatchObject({ regNo: null, regNote: "NEW VASAI MH 48" });
  });
});

describe("status cannot be cleared", () => {
  it("answers 400 (not 500) for a null or empty renewalStatus", async () => {
    const p = await mk({ dueDate: "2026-12-01" });
    for (const renewalStatus of [null, ""]) {
      const res = await app.inject({
        method: "PATCH",
        url: `/api/policies/${p.id}`,
        payload: { renewalStatus },
        cookies,
      });
      expect(res.statusCode, String(renewalStatus)).toBe(400);
      expect(res.json().error.fields.renewalStatus).toBeTruthy();
    }
  });
});

describe("the calendar day follows the app time zone, not UTC", () => {
  it("at 20:00 UTC it is already the next day in India: yesterday's policy is overdue", async () => {
    const late = await authedApp({ now: () => new Date("2026-11-25T20:00:00Z") });
    await late.app.inject({
      method: "POST",
      url: "/api/policies",
      payload: { clientId, dueDate: "2026-11-25", policyNo: "IST-TODAY" },
      cookies: late.cookies,
    });
    const overdue = (
      await late.app.inject({
        method: "GET",
        url: "/api/policies?due=overdue",
        cookies: late.cookies,
      })
    ).json().items;
    expect(overdue.map((p: { policyNo: string }) => p.policyNo)).toEqual(["IST-TODAY"]);
  });
});

describe("filters", () => {
  const seed = async () => {
    await mk({ dueDate: "2026-11-24", policyNo: "YESTERDAY" });
    await mk({ dueDate: "2026-11-25", policyNo: "TODAY" });
    await mk({ dueDate: "2026-12-25", policyNo: "PLUS30" });
    await mk({ dueDate: "2026-12-26", policyNo: "PLUS31" });
    await mk({ dueDate: "2026-11-20", policyNo: "OLD-RENEWED", renewalStatus: "renewed" });
    await mk({ dueDate: "2026-12-01", policyNo: "SOON-LOST", renewalStatus: "lost" });
  };
  const numbers = async (qs: string) =>
    ((await get(`/api/policies?${qs}`)).json().items as { policyNo: string }[])
      .map((p) => p.policyNo)
      .sort();

  it("overdue = before today, not renewed or lost; today is not overdue", async () => {
    await seed();
    expect(await numbers("due=overdue")).toEqual(["YESTERDAY"]);
  });
  it("soon = today through today+30 inclusive, not renewed or lost", async () => {
    await seed();
    expect(await numbers("due=soon")).toEqual(["PLUS30", "TODAY"]);
  });
  it("the soon window follows the today_window_days setting", async () => {
    await seed();
    await prisma.setting.create({ data: { key: "today_window_days", value: "5" } });
    expect(await numbers("due=soon")).toEqual(["TODAY"]);
  });
  it("filters by status, client, insurer and an inclusive due range", async () => {
    await seed();
    const other = await prisma.client.create({ data: { name: "Other" } });
    await app.inject({
      method: "POST",
      url: "/api/policies",
      payload: {
        clientId: other.id,
        dueDate: "2026-12-10",
        policyNo: "OTHER",
        insurer: "TATA AIG General",
      },
      cookies,
    });
    expect(await numbers("status=lost")).toEqual(["SOON-LOST"]);
    expect(await numbers(`clientId=${other.id}`)).toEqual(["OTHER"]);
    expect(await numbers("insurer=tata")).toEqual(["OTHER"]);
    expect(await numbers("dueFrom=2026-11-24&dueTo=2026-11-25")).toEqual(["TODAY", "YESTERDAY"]);
  });
  it("orders by due date, earliest first", async () => {
    await seed();
    const items = (await get("/api/policies")).json().items as { dueDate: string }[];
    const dates = items.map((i) => i.dueDate);
    expect(dates).toEqual([...dates].sort());
  });
  it("ignores unknown filter values instead of failing", async () => {
    await seed();
    expect((await get("/api/policies?status=banana&due=nope&dueFrom=garbage")).statusCode).toBe(
      200,
    );
  });
  it("never answers 500 for repeated parameters", async () => {
    for (const qs of [
      "q=a&q=b",
      "status=lost&status=promised",
      "due=soon&due=overdue",
      "page=1&page=2",
    ]) {
      expect((await get(`/api/policies?${qs}`)).statusCode, qs).toBe(200);
    }
  });
});

describe("search", () => {
  it("finds by policy no, client name or registration number; wildcards are plain text", async () => {
    await mk({
      dueDate: "2026-12-01",
      policyNo: "TATA-98765",
      vehicle: { regNo: "MH04KD6738", makeModel: "HYUNDAI CRETA" },
    });
    for (const q of ["98765", "salman", "kd6738", "creta"]) {
      expect(
        ((await get(`/api/policies?q=${encodeURIComponent(q)}`)).json().items as unknown[]).length,
        q,
      ).toBe(1);
    }
    for (const q of ["%", "_", "zzz"]) {
      expect(
        ((await get(`/api/policies?q=${encodeURIComponent(q)}`)).json().items as unknown[]).length,
        q,
      ).toBe(0);
    }
  });
});

describe("read, update, delete", () => {
  it("returns a policy whose client was deleted, marking the client deleted", async () => {
    const p = await mk({ dueDate: "2026-12-01" });
    await prisma.client.update({ where: { id: clientId }, data: { deletedAt: new Date() } });
    const res = await get(`/api/policies/${p.id}`);
    expect(res.statusCode).toBe(200);
    expect(res.json().client).toMatchObject({ name: "Salman Patel", deleted: true });
  });
  it("PATCH changes only supplied fields and can clear one", async () => {
    const p = await mk({ dueDate: "2026-12-01", insurer: "TATA", notes: "keep" });
    const res = await app.inject({
      method: "PATCH",
      url: `/api/policies/${p.id}`,
      payload: { insurer: "", renewalStatus: "promised" },
      cookies,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      insurer: null,
      notes: "keep",
      renewalStatus: "promised",
      dueDate: "2026-12-01",
    });
  });
  it("PATCH cannot remove the due date", async () => {
    const p = await mk({ dueDate: "2026-12-01" });
    const res = await app.inject({
      method: "PATCH",
      url: `/api/policies/${p.id}`,
      payload: { dueDate: "" },
      cookies,
    });
    expect(res.statusCode).toBe(400);
  });
  it("deletes softly, hides from the list, and restores", async () => {
    const p = await mk({ dueDate: "2026-12-01" });
    expect(
      (await app.inject({ method: "DELETE", url: `/api/policies/${p.id}`, cookies })).statusCode,
    ).toBe(204);
    expect((await get(`/api/policies/${p.id}`)).statusCode).toBe(404);
    expect((await get("/api/policies")).json().total).toBe(0);
    expect(
      (await app.inject({ method: "POST", url: `/api/policies/${p.id}/restore`, cookies }))
        .statusCode,
    ).toBe(200);
    expect((await get("/api/policies")).json().total).toBe(1);
  });
  it("returns a clean 404 for unknown, deleted and non-uuid ids", async () => {
    const p = await mk({ dueDate: "2026-12-01" });
    await app.inject({ method: "DELETE", url: `/api/policies/${p.id}`, cookies });
    for (const id of [NIL_UUID, p.id, "nope"]) {
      for (const method of ["GET", "PATCH", "DELETE"] as const) {
        const res = await app.inject({
          method,
          url: `/api/policies/${id}`,
          payload: method === "PATCH" ? { notes: "x" } : undefined,
          cookies,
        });
        expect(res.statusCode, `${method} ${id}`).toBe(404);
      }
    }
  });
});

describe("auth", () => {
  it("requires a session", async () => {
    expect((await app.inject({ method: "GET", url: "/api/policies" })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "POST", url: "/api/policies", payload: {} })).statusCode,
    ).toBe(401);
  });
});
