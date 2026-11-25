import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import manifest from "./manifest";

const m = manifest();

it("has the required app identity", () => {
  expect(m.name).toBe("Client Manager");
  expect(m.short_name).toBe("Clients");
  expect(m.display).toBe("standalone");
  expect(m.background_color).toBe("#F5F7FB");
  expect(m.theme_color).toBe("#1F2A5A");
  expect(m.start_url).toBe("/today");
});

it("lists 192 and 512 icons that exist in public/, one maskable", () => {
  const icons = m.icons ?? [];
  expect(icons.map((i) => i.sizes).sort()).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  for (const icon of icons) {
    expect(existsSync(join(__dirname, "..", "public", icon.src.replace(/^\//, "")))).toBe(true);
  }
});
