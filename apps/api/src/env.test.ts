import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";

const base = { DATABASE_URL: "postgresql://cm:cm@localhost:5433/clientmanager" };

describe("loadEnv", () => {
  it("throws naming DATABASE_URL when missing", () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });
  it("throws naming PORT when not a number", () => {
    expect(() => loadEnv({ ...base, PORT: "abc" })).toThrow(/PORT/);
  });
  it("defaults PORT to 4000 as a number", () => {
    expect(loadEnv(base).PORT).toBe(4000);
  });
  it("rejects a non-postgres DATABASE_URL", () => {
    expect(() => loadEnv({ DATABASE_URL: "mysql://u:p@localhost/db" })).toThrow(/DATABASE_URL/);
  });
});
