// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ClientCard } from "./ClientCard";
import type { ClientDto } from "../lib/clientsApi";

afterEach(cleanup);

const base: ClientDto = {
  id: "c1",
  name: "Salman Patel",
  mobile: "9820732667",
  altMobile: null,
  email: null,
  address: null,
  notes: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("ClientCard", () => {
  it("links to the client page", () => {
    render(<ClientCard client={base} />);
    expect(screen.getByRole("link", { name: /salman patel/i }).getAttribute("href")).toBe(
      "/clients/c1",
    );
  });

  it("shows Call and WhatsApp links when there is a mobile", () => {
    render(<ClientCard client={base} />);
    expect(screen.getByRole("link", { name: /call/i }).getAttribute("href")).toBe("tel:9820732667");
    expect(screen.getByRole("link", { name: /whatsapp/i }).getAttribute("href")).toBe(
      "https://wa.me/919820732667",
    );
  });

  it("shows no Call/WhatsApp buttons and says 'No phone' when there is no mobile", () => {
    render(<ClientCard client={{ ...base, mobile: null }} />);
    expect(screen.queryByRole("link", { name: /call/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /whatsapp/i })).toBeNull();
    expect(screen.getByText("No phone")).toBeTruthy();
  });

  it("wraps very long names and renders emoji", () => {
    const long = "A".repeat(300);
    render(<ClientCard client={{ ...base, name: `${long} \u{1F697}` }} />);
    const name = screen.getByText(new RegExp(`^A{300}`));
    expect(name.className).toContain("break-words");
  });

  it("makes Call and WhatsApp at least 44px tall", () => {
    render(<ClientCard client={base} />);
    expect(screen.getByRole("link", { name: /call/i }).className).toContain("min-h-11");
    expect(screen.getByRole("link", { name: /whatsapp/i }).className).toContain("min-h-11");
  });
});
