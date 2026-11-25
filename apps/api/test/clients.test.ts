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
  await prisma.followUp.deleteMany();
  await prisma.policy.deleteMany();
  await prisma.vehicleDeal.deleteMany();
  await prisma.client.deleteMany();
});
afterAll(() => prisma.$disconnect());

const post = (payload: unknown) =>
  app.inject({ method: "POST", url: "/api/clients", payload: payload as object, cookies });
const list = (qs = "") => app.inject({ method: "GET", url: `/api/clients${qs}`, cookies });

describe("create", () => {
  it("creates with only a name", async () => {
    const res = await post({ name: "Asha" });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ name: "Asha", mobile: null });
  });
  it("stores the normalized mobile", async () => {
    const res = await post({ name: "Asha", mobile: "98207 32667" });
    expect(res.json().mobile).toBe("9820732667");
  });
  it("rejects an empty name with a field error", async () => {
    const res = await post({ name: "  " });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("validation_error");
    expect(res.json().error.fields.name).toBeTruthy();
  });
  it("still allows a client whose number matches another (warning only)", async () => {
    await post({ name: "A", mobile: "9820732667" });
    expect((await post({ name: "B", mobile: "+91 98207 32667" })).statusCode).toBe(201);
  });
});

describe("list and search", () => {
  it("pages 20 at a time and reports the total", async () => {
    for (let i = 0; i < 25; i++)
      await prisma.client.create({ data: { name: `Client ${String(i).padStart(2, "0")}` } });
    const p1 = (await list()).json();
    expect(p1.items).toHaveLength(20);
    expect(p1.total).toBe(25);
    const p2 = (await list("?page=2")).json();
    expect(p2.items).toHaveLength(5);
  });
  it("excludes deleted clients", async () => {
    const c = (await post({ name: "Gone" })).json();
    await app.inject({ method: "DELETE", url: `/api/clients/${c.id}`, cookies });
    expect((await list()).json().total).toBe(0);
  });
  it("finds by name case-insensitively", async () => {
    await post({ name: "Salman Patel" });
    expect((await list("?q=salMAN")).json().items).toHaveLength(1);
  });
  it("finds by phone in any format or by the last digits", async () => {
    await post({ name: "Phone Person", mobile: "9820732667" });
    for (const q of ["98207 32667", "%2B919820732667", "32667", "09820732667"]) {
      expect((await list(`?q=${q}`)).json().items, q).toHaveLength(1);
    }
  });
  it("treats wildcards and odd input as plain text", async () => {
    await post({ name: "Normal Person", mobile: "9820732667" });
    for (const q of [
      "%25",
      "_",
      "%27",
      encodeURIComponent("'; drop table clients; --"),
      "a".repeat(5000),
    ]) {
      const res = await list(`?q=${q}`);
      expect(res.statusCode, q.slice(0, 20)).toBe(200);
      expect(res.json().items, q.slice(0, 20)).toHaveLength(0);
    }
  });
  it("still finds a name that really contains % or _", async () => {
    await post({ name: "100% Motors_Ltd" });
    expect((await list("?q=100%25")).json().items).toHaveLength(1);
    expect((await list("?q=s_L")).json().items).toHaveLength(1);
    expect((await list("?q=s_X")).json().items).toHaveLength(0);
  });
  it("lists two clients with the same name separately", async () => {
    await post({ name: "Same Name", mobile: "9000000001" });
    await post({ name: "Same Name", mobile: "9000000002" });
    expect((await list("?q=same")).json().items).toHaveLength(2);
  });
});

describe("repeated or odd query parameters", () => {
  it("never answers 500 for a repeated q, page or mobile parameter", async () => {
    await post({ name: "Asha", mobile: "9820732667" });
    for (const url of [
      "/api/clients?q=a&q=b",
      "/api/clients?page=1&page=2",
      "/api/clients?pageSize=5&pageSize=6",
      "/api/clients/duplicates?mobile=9820732667&mobile=1",
    ]) {
      expect((await app.inject({ method: "GET", url, cookies })).statusCode, url).toBe(200);
    }
  });
});

describe("duplicates", () => {
  it("matches the same number in another format and ignores other numbers", async () => {
    await post({ name: "Old", mobile: "09820732667" });
    const hit = await app.inject({
      method: "GET",
      url: "/api/clients/duplicates?mobile=%2B91%2098207%2032667",
      cookies,
    });
    expect(hit.json().items.map((i: { name: string }) => i.name)).toEqual(["Old"]);
    const miss = await app.inject({
      method: "GET",
      url: "/api/clients/duplicates?mobile=9111111111",
      cookies,
    });
    expect(miss.json().items).toEqual([]);
  });
});

describe("read, update, delete, restore", () => {
  it("updates only the supplied fields", async () => {
    const c = (await post({ name: "Asha", mobile: "9820732667", notes: "keep" })).json();
    const res = await app.inject({
      method: "PATCH",
      url: `/api/clients/${c.id}`,
      payload: { name: "Asha K" },
      cookies,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ name: "Asha K", mobile: "9820732667", notes: "keep" });
  });
  it("deletes softly and restores", async () => {
    const c = (await post({ name: "Asha" })).json();
    expect(
      (await app.inject({ method: "DELETE", url: `/api/clients/${c.id}`, cookies })).statusCode,
    ).toBe(204);
    expect(
      (await app.inject({ method: "GET", url: `/api/clients/${c.id}`, cookies })).statusCode,
    ).toBe(404);
    expect(
      (await app.inject({ method: "POST", url: `/api/clients/${c.id}/restore`, cookies }))
        .statusCode,
    ).toBe(200);
    expect((await list()).json().total).toBe(1);
  });
  it("returns a clean 404 for unknown, deleted and non-uuid ids", async () => {
    const c = (await post({ name: "Asha" })).json();
    await app.inject({ method: "DELETE", url: `/api/clients/${c.id}`, cookies });
    for (const id of [NIL_UUID, c.id, "not-a-uuid"]) {
      for (const method of ["GET", "PATCH", "DELETE"] as const) {
        const res = await app.inject({
          method,
          url: `/api/clients/${id}`,
          payload: method === "PATCH" ? { name: "x" } : undefined,
          cookies,
        });
        expect(res.statusCode, `${method} ${id}`).toBe(404);
        expect(res.json().error.code).toBe("not_found");
      }
    }
  });
});

describe("auth", () => {
  it("requires a session on every route", async () => {
    for (const [method, url] of [
      ["GET", "/api/clients"],
      ["POST", "/api/clients"],
      ["GET", `/api/clients/${NIL_UUID}`],
      ["GET", "/api/clients/duplicates?mobile=1"],
    ] as const) {
      expect((await app.inject({ method, url })).statusCode, url).toBe(401);
    }
  });
});
