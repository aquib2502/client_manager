import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";

const base = {
  DATABASE_URL: "postgresql://cm:cm@localhost:5433/clientmanager",
  SESSION_SECRET: "x".repeat(40),
};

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
    expect(() => loadEnv({ ...base, DATABASE_URL: "mysql://u:p@localhost/db" })).toThrow(
      /DATABASE_URL/,
    );
  });
  it("throws naming SESSION_SECRET when missing", () => {
    expect(() => loadEnv({ DATABASE_URL: base.DATABASE_URL })).toThrow(/SESSION_SECRET/);
  });
  it("throws naming SESSION_SECRET when shorter than 32 chars", () => {
    expect(() => loadEnv({ ...base, SESSION_SECRET: "short" })).toThrow(/SESSION_SECRET/);
  });
});
