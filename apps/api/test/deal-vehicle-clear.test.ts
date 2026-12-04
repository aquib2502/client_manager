import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp());
});
beforeEach(() => wipeBusinessData());
afterAll(() => prisma.$disconnect());

const create = async (vehicle: object) =>
  (await app.inject({ method: "POST", url: "/api/deals", payload: { vehicle }, cookies })).json();
const patch = (id: string, vehicle: object) =>
  app.inject({ method: "PATCH", url: `/api/deals/${id}`, payload: { vehicle }, cookies });

describe("clearing vehicle details on a deal", () => {
  it("empties the fields sent blank and leaves the others", async () => {
    const deal = await create({
      regNo: "MH01ZZ0001", makeModel: "Sample", regYear: 2019, fuel: "Petrol",
      engineNo: "E1", chassisNo: "C1", kind: "Car",
    });
    const res = await patch(deal.id, {
      makeModel: "", regYear: null, fuel: "", engineNo: "", chassisNo: "C2", kind: "",
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().vehicle).toMatchObject({
      regNo: "MH01ZZ0001", makeModel: null, regYear: null, fuel: null,
      engineNo: null, chassisNo: "C2", kind: null,
    });
  });

  it("refuses to remove the registration number", async () => {
    const deal = await create({ regNo: "MH01ZZ0001", makeModel: "Sample" });
    const res = await patch(deal.id, { regNo: "", makeModel: "Sample" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields.regNo).toBe("Change the number instead of removing it");
  });

  it("refuses to leave the vehicle with no name at all", async () => {
    const deal = await create({ makeModel: "Sample" });
    const res = await patch(deal.id, { makeModel: "" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields.vehicle).toBe("Enter the registration number or make/model");
  });
});
