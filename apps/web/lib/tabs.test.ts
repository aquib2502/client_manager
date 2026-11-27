import { expect, it } from "vitest";
import { TABS, activeTab } from "./tabs";

it("has exactly the five tabs in order", () => {
  expect(TABS.map((t) => t.label)).toEqual(["Dashboard", "Clients", "Policies", "Deals", "More"]);
  expect(TABS.map((t) => t.href)).toEqual(["/today", "/clients", "/policies", "/deals", "/more"]);
});

it("activeTab matches by path prefix", () => {
  expect(activeTab("/clients/123")?.label).toBe("Clients");
  expect(activeTab("/today")?.label).toBe("Dashboard");
  expect(activeTab("/clientsx")).toBeUndefined();
  expect(activeTab("/login")).toBeUndefined();
});
