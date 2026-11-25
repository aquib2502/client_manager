import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { NIL_UUID, authedApp } from "./helpers";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp());
});
beforeEach(async () => {
  await prisma.attachment.deleteMany();
  await prisma.dealExpense.deleteMany();
  await prisma.vehicleDeal.deleteMany();
  await prisma.followUp.deleteMany();
  await prisma.policy.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.client.deleteMany();
});
afterAll(() => prisma.$disconnect());

const post = (payload: unknown) =>
  app.inject({ method: "POST", url: "/api/vehicles", payload: payload as object, cookies });

describe("create", () => {
  it("creates an empty vehicle, twice, since reg no is optional", async () => {
    expect((await post({})).statusCode).toBe(201);
    expect((await post({})).statusCode).toBe(201);
  });
  it("stores the reg no normalized", async () => {
    const res = await post({ regNo: "mh 04 kd-6738", makeModel: "Hyundai Creta" });
    expect(res.json().regNo).toBe("MH04KD6738");
  });
  it("stores an empty reg no as null", async () => {
    expect((await post({ regNo: "" })).json().regNo).toBeNull();
  });
  it("returns 409 with the existing id when the reg no is taken in any format", async () => {
    const first = (await post({ regNo: "MH04KD6738" })).json();
    const res = await post({ regNo: "mh 04-kd 6738" });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({ code: "duplicate_reg_no", existingId: first.id });
  });
});

describe("update", () => {
  it("returns 409 when changing to another vehicle's reg no", async () => {
    await post({ regNo: "MH04KD6738" });
    const other = (await post({ regNo: "MH01AA0001" })).json();
    const res = await app.inject({
      method: "PATCH",
      url: `/api/vehicles/${other.id}`,
      payload: { regNo: "mh04kd6738" },
      cookies,
    });
    expect(res.statusCode).toBe(409);
  });
  it("lets a vehicle keep its own reg no and edit other fields", async () => {
    const v = (await post({ regNo: "MH04KD6738" })).json();
    const res = await app.inject({
      method: "PATCH",
      url: `/api/vehicles/${v.id}`,
      payload: { regNo: "MH 04 KD 6738", fuel: "Diesel" },
      cookies,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ regNo: "MH04KD6738", fuel: "Diesel" });
  });
});

describe("search", () => {
  it("finds by reg no fragment or make/model, case-insensitively", async () => {
    await post({ regNo: "MH04KD6738", makeModel: "HYUNDAI CRETA CRDI" });
    for (const q of ["kd6738", "mh 04", "creta"]) {
      const res = await app.inject({
        method: "GET",
        url: `/api/vehicles?q=${encodeURIComponent(q)}`,
        cookies,
      });
      expect(res.json().items, q).toHaveLength(1);
    }
  });
});

describe("repeated query parameters", () => {
  it("never answers 500 for a repeated q or page", async () => {
    for (const url of ["/api/vehicles?q=a&q=b", "/api/vehicles?page=1&page=2"]) {
      expect((await app.inject({ method: "GET", url, cookies })).statusCode, url).toBe(200);
    }
  });
});

describe("delete", () => {
  it("deletes an unused vehicle", async () => {
    const v = (await post({ regNo: "MH04KD6738" })).json();
    expect(
      (await app.inject({ method: "DELETE", url: `/api/vehicles/${v.id}`, cookies })).statusCode,
    ).toBe(204);
    expect(
      (await app.inject({ method: "GET", url: `/api/vehicles/${v.id}`, cookies })).statusCode,
    ).toBe(404);
  });
  it("refuses to delete a vehicle used by a policy (409 in_use)", async () => {
    const v = (await post({ regNo: "MH04KD6738" })).json();
    const client = await prisma.client.create({ data: { name: "A" } });
    await prisma.policy.create({ data: { clientId: client.id, vehicleId: v.id } });
    const res = await app.inject({ method: "DELETE", url: `/api/vehicles/${v.id}`, cookies });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("in_use");
  });
  it("refuses to delete a vehicle used by a deal", async () => {
    const v = (await post({})).json();
    await prisma.vehicleDeal.create({ data: { vehicleId: v.id } });
    expect(
      (await app.inject({ method: "DELETE", url: `/api/vehicles/${v.id}`, cookies })).statusCode,
    ).toBe(409);
  });
});

describe("errors and auth", () => {
  it("returns 404 for unknown and non-uuid ids", async () => {
    for (const id of [NIL_UUID, "nope"]) {
      expect(
        (await app.inject({ method: "GET", url: `/api/vehicles/${id}`, cookies })).statusCode,
      ).toBe(404);
      expect(
        (await app.inject({ method: "DELETE", url: `/api/vehicles/${id}`, cookies })).statusCode,
      ).toBe(404);
    }
  });
  it("requires a session", async () => {
    expect((await app.inject({ method: "GET", url: "/api/vehicles" })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "POST", url: "/api/vehicles", payload: {} })).statusCode,
    ).toBe(401);
  });
});
