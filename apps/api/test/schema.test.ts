import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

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

describe("schema", () => {
  it("allows many vehicles with no reg_no", async () => {
    await prisma.vehicle.create({ data: {} });
    await prisma.vehicle.create({ data: {} });
    expect(await prisma.vehicle.count()).toBe(2);
  });

  it("rejects two policies with the same policy_no", async () => {
    const client = await prisma.client.create({ data: { name: "A" } });
    const vehicle = await prisma.vehicle.create({ data: { regNo: "MH04KD6738" } });
    const data = { clientId: client.id, vehicleId: vehicle.id, policyNo: "P-1" };
    await prisma.policy.create({ data });
    await expect(prisma.policy.create({ data })).rejects.toThrow();
  });

  it("stores mobile numbers exactly as typed", async () => {
    const a = await prisma.client.create({ data: { name: "A", mobile: "+919920732667" } });
    const b = await prisma.client.create({ data: { name: "B", mobile: "09920732667" } });
    expect((await prisma.client.findUniqueOrThrow({ where: { id: a.id } })).mobile).toBe(
      "+919920732667",
    );
    expect((await prisma.client.findUniqueOrThrow({ where: { id: b.id } })).mobile).toBe(
      "09920732667",
    );
  });

  it("defaults renewal_status to follow_up with only client and vehicle given", async () => {
    const client = await prisma.client.create({ data: { name: "A" } });
    const vehicle = await prisma.vehicle.create({ data: {} });
    const policy = await prisma.policy.create({
      data: { clientId: client.id, vehicleId: vehicle.id },
    });
    expect(policy.renewalStatus).toBe("follow_up");
  });

  it("accepts a deal whose seller is only a name (no client)", async () => {
    const vehicle = await prisma.vehicle.create({ data: {} });
    const deal = await prisma.vehicleDeal.create({
      data: { vehicleId: vehicle.id, sellerName: "Raju", buyPrice: 200000 },
    });
    expect(deal.sellerClientId).toBeNull();
    expect(deal.status).toBe("in_stock");
  });
});
