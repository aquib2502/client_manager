import { describe, expect, it } from "vitest";
import { assertTestDatabase } from "./guard";

describe("assertTestDatabase", () => {
  it("refuses a database whose name does not contain 'test'", () => {
    expect(() => assertTestDatabase("postgresql://cm:cm@localhost:5433/clientmanager")).toThrow(
      /test/i,
    );
  });
  it("refuses a missing URL", () => {
    expect(() => assertTestDatabase(undefined)).toThrow(/TEST_DATABASE_URL/);
  });
  it("accepts a test database", () => {
    expect(() =>
      assertTestDatabase("postgresql://cm:cm@localhost:5433/clientmanager_test"),
    ).not.toThrow();
  });
});
