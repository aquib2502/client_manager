import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { authedApp, wipeBusinessData } from "./helpers";

// 10:00 UTC on 4 Dec 2026 = 15:30 in India
const NOW = new Date("2026-12-04T10:00:00Z");
let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];

beforeAll(async () => {
  ({ app, cookies } = await authedApp({ now: () => NOW }));
});
afterAll(() => prisma.$disconnect());

beforeEach(async () => {
  await wipeBusinessData();
  const make = async (
    name: string,
    mobile: string | null,
    createdAt: string,
    status?: "follow_up" | "promised" | "renewed" | "lost",
    deletedPolicy = false,
  ) => {
    const c = await prisma.client.create({ data: { name, mobile, createdAt: new Date(createdAt) } });
    if (status) {
      await prisma.policy.create({
        data: { clientId: c.id, renewalStatus: status, deletedAt: deletedPolicy ? new Date() : null },
      });
    }
  };
  await make("Asha", "9000000001", "2026-12-02T05:00:00Z", "follow_up");
  await make("Bina", null, "2026-11-30T20:00:00Z", "promised"); // already 1 Dec in India
  await make("Chetan", "", "2026-11-30T10:00:00Z", "renewed");
  await make("Dev", "9000000004", "2026-10-15T10:00:00Z", "lost");
  await make("Esha", "9000000005", "2026-09-01T10:00:00Z", "follow_up", true);
});

const names = async (qs: string) => {
  const res = await app.inject({ method: "GET", url: `/api/clients?${qs}`, cookies });
  expect(res.statusCode, qs).toBe(200);
  const body = res.json();
  expect(body.total).toBe(body.items.length);
  return (body.items as { name: string }[]).map((c) => c.name);
};

describe("client filters", () => {
  it("filters by phone, counting an empty number as none", async () => {
    expect(await names("phone=has")).toEqual(["Asha", "Dev", "Esha"]);
    expect(await names("phone=none")).toEqual(["Bina", "Chetan"]);
  });

  it("filters by open renewal, ignoring renewed, lost and deleted policies", async () => {
    expect(await names("renewal=open")).toEqual(["Asha", "Bina"]);
    expect(await names("renewal=none")).toEqual(["Chetan", "Dev", "Esha"]);
  });

  it("filters 'this month' and a date range by the day in the app time zone, inclusive", async () => {
    expect(await names("added=month")).toEqual(["Asha", "Bina"]);
    expect(await names("addedFrom=2026-10-15&addedTo=2026-11-30")).toEqual(["Chetan", "Dev"]);
    expect(await names("addedFrom=2026-12-01")).toEqual(["Asha", "Bina"]);
    expect(await names("addedTo=2026-09-01")).toEqual(["Esha"]);
  });

  it("sorts by name by default, or newest first", async () => {
    expect(await names("")).toEqual(["Asha", "Bina", "Chetan", "Dev", "Esha"]);
    expect(await names("sort=newest")).toEqual(["Asha", "Bina", "Chetan", "Dev", "Esha"].slice());
    await prisma.client.updateMany({ where: { name: "Esha" }, data: { createdAt: new Date("2026-12-03T00:00:00Z") } });
    expect(await names("sort=newest")).toEqual(["Esha", "Asha", "Bina", "Chetan", "Dev"]);
  });

  it("combines filters with each other and with search", async () => {
    expect(await names("phone=has&renewal=open")).toEqual(["Asha"]);
    expect(await names("phone=none&q=che")).toEqual(["Chetan"]);
  });

  it("ignores unknown or repeated values instead of failing", async () => {
    expect(await names("phone=banana&renewal=x&added=y&addedFrom=nope&sort=z")).toHaveLength(5);
    expect(await names("phone=none&phone=has")).toEqual(["Bina", "Chetan"]);
  });
});
