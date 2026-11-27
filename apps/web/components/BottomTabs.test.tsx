// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/clients/123",
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { BottomTabs } from "./BottomTabs";

afterEach(cleanup);

it("marks only the current section as aria-current=page", () => {
  render(<BottomTabs />);
  const current = screen
    .getAllByRole("link")
    .filter((l) => l.getAttribute("aria-current") === "page");
  expect(current.map((l) => l.textContent)).toEqual(["Clients"]);
});

it("renders five links, each at least 44px tall (min-h-11)", () => {
  render(<BottomTabs />);
  const links = screen.getAllByRole("link");
  expect(links).toHaveLength(5);
  for (const l of links) expect(l.className).toContain("min-h-11");
});
