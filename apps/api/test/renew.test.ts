import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { NIL_UUID, authedApp, wipeBusinessData } from "./helpers";

const NOW = new Date("2026-11-25T10:00:00Z");

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];
let clientId: string;

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
beforeEach(async () => {
  await wipeBusinessData();
  clientId = (await prisma.client.create({ data: { name: "Salman" } })).id;
});
afterAll(() => prisma.$disconnect());

const create = async (payload: Record<string, unknown>) =>
  (
    await app.inject({
      method: "POST",
      url: "/api/policies",
      payload: { clientId, dueDate: "2026-01-02", ...payload },
      cookies,
    })
  ).json();
const renew = (id: string, payload?: Record<string, unknown>) =>
  app.inject({ method: "POST", url: `/api/policies/${id}/renew`, payload, cookies });
const read = async (id: string) =>
  (await app.inject({ method: "GET", url: `/api/policies/${id}`, cookies })).json();

const full = {
  endDate: "2026-01-02",
  startDate: "2025-01-03",
  dueDate: "2026-01-02",
  policyNo: "OLD-1",
  proposalNo: "PRO-1",
  insurer: "TATA AIG",
  product: "PRIVATE CAR COMPREHENSIVE",
  subProduct: "Comprehensive",
  lob: "Motor",
  paymentMode: "Online",
  premiumPaymentMode: "Annual",
  associateCode: "BWA0214",
  associateName: "Misbah",
  rmSaName: "Asif",
  bmName: "Abutalha",
  grossPremium: 20961,
  netPremium: 17763,
  ncbPercent: 45,
  notes: "old note",
  vehicle: { regNo: "MH04KD6738", makeModel: "CRETA" },
};

describe("renew", () => {
  it("creates next year's policy, copying the listed fields and none of the excluded ones", async () => {
    const old = await create(full);
    const res = await renew(old.id);
    expect(res.statusCode).toBe(201);
    const n = res.json();
    expect(n).toMatchObject({
      renewalOfId: old.id,
      policyType: "Rollover",
      renewalStatus: "follow_up",
      clientId,
      vehicleId: old.vehicleId,
      insurer: "TATA AIG",
      product: "PRIVATE CAR COMPREHENSIVE",
      subProduct: "Comprehensive",
      lob: "Motor",
      paymentMode: "Online",
      premiumPaymentMode: "Annual",
      associateCode: "BWA0214",
      associateName: "Misbah",
      rmSaName: "Asif",
      bmName: "Abutalha",
    });
    for (const excluded of [
      "policyNo",
      "proposalNo",
      "grossPremium",
      "netPremium",
      "ncbPercent",
      "notes",
      "loginDate",
      "issuanceDate",
    ]) {
      expect(n[excluded], excluded).toBeNull();
    }
    expect(n).toMatchObject({
      startDate: "2026-01-03",
      endDate: "2027-01-02",
      dueDate: "2027-01-02",
    });
  });

  it("marks the old policy renewed", async () => {
    const old = await create(full);
    await renew(old.id);
    expect((await read(old.id)).renewalStatus).toBe("renewed");
  });

  it("handles a Feb 29 end date", async () => {
    const old = await create({ endDate: "2024-02-29", dueDate: "2024-02-29" });
    expect((await renew(old.id)).json()).toMatchObject({
      startDate: "2024-03-01",
      endDate: "2025-02-28",
    });
  });

  it("uses the due date when there is no end date", async () => {
    const old = await create({ dueDate: "2026-03-10" });
    expect((await renew(old.id)).json()).toMatchObject({
      startDate: "2026-03-11",
      endDate: "2027-03-10",
      dueDate: "2027-03-10",
    });
  });

  it("lets explicit dates override the computed ones", async () => {
    const old = await create(full);
    const n = (
      await renew(old.id, { startDate: "2026-02-01", endDate: "2027-01-31", dueDate: "2027-01-15" })
    ).json();
    expect(n).toMatchObject({
      startDate: "2026-02-01",
      endDate: "2027-01-31",
      dueDate: "2027-01-15",
    });
  });

  it("rejects a bad override date", async () => {
    const old = await create(full);
    const res = await renew(old.id, { endDate: "2027-02-30" });
    expect(res.statusCode).toBe(400);
  });

  it("is allowed after the status was set to renewed by a follow-up, as long as no renewal exists yet", async () => {
    const old = await create(full);
    await app.inject({
      method: "POST",
      url: `/api/policies/${old.id}/follow-ups`,
      payload: { outcome: "renewed" },
      cookies,
    });
    expect((await read(old.id)).renewalStatus).toBe("renewed");
    expect((await renew(old.id)).statusCode).toBe(201);
  });

  it("refuses a second renewal with 409 already_renewed", async () => {
    const old = await create(full);
    expect((await renew(old.id)).statusCode).toBe(201);
    const again = await renew(old.id);
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("already_renewed");
    expect(await prisma.policy.count({ where: { renewalOfId: old.id } })).toBe(1);
  });

  it("allows renewing again after the first renewal was deleted", async () => {
    const old = await create(full);
    const first = (await renew(old.id)).json();
    await app.inject({ method: "DELETE", url: `/api/policies/${first.id}`, cookies });
    expect((await renew(old.id)).statusCode).toBe(201);
  });

  it("creates exactly one new policy when two renew requests arrive together", async () => {
    const old = await create(full);
    const results = await Promise.all([renew(old.id), renew(old.id), renew(old.id)]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409, 409]);
    expect(await prisma.policy.count({ where: { renewalOfId: old.id } })).toBe(1);
  });

  it("deleting the only live renewal re-opens the original; restoring it marks the original renewed again", async () => {
    const old = await create(full);
    const first = (await renew(old.id)).json();
    expect((await read(old.id)).renewalStatus).toBe("renewed");
    await app.inject({ method: "DELETE", url: `/api/policies/${first.id}`, cookies });
    expect((await read(old.id)).renewalStatus).toBe("follow_up");
    await app.inject({ method: "POST", url: `/api/policies/${first.id}/restore`, cookies });
    expect((await read(old.id)).renewalStatus).toBe("renewed");
  });

  it("will not restore a renewal when another live renewal of the same policy exists (409)", async () => {
    const old = await create(full);
    const first = (await renew(old.id)).json();
    await app.inject({ method: "DELETE", url: `/api/policies/${first.id}`, cookies });
    const second = (await renew(old.id)).json();
    const res = await app.inject({
      method: "POST",
      url: `/api/policies/${first.id}/restore`,
      cookies,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("already_renewed");
    expect(await prisma.policy.count({ where: { renewalOfId: old.id, deletedAt: null } })).toBe(1);
    // after the second is deleted, the first can come back
    await app.inject({ method: "DELETE", url: `/api/policies/${second.id}`, cookies });
    expect(
      (await app.inject({ method: "POST", url: `/api/policies/${first.id}/restore`, cookies }))
        .statusCode,
    ).toBe(200);
  });

  it("returns 404 for unknown, deleted and non-uuid policies", async () => {
    const old = await create(full);
    await app.inject({ method: "DELETE", url: `/api/policies/${old.id}`, cookies });
    for (const id of [NIL_UUID, old.id, "nope"]) expect((await renew(id)).statusCode, id).toBe(404);
  });

  it("requires a session", async () => {
    expect(
      (await app.inject({ method: "POST", url: `/api/policies/${NIL_UUID}/renew` })).statusCode,
    ).toBe(401);
  });
});
