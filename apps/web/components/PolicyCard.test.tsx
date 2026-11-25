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

import { PolicyCard } from "./PolicyCard";
import { StatusBadge } from "./StatusBadge";
import { dueLabel } from "../lib/dueLabel";
import type { PolicyDto } from "../lib/policiesApi";

afterEach(cleanup);

const TODAY = "2026-11-25";
const base = {
  id: "p1",
  dueDate: "2026-11-30",
  renewalStatus: "follow_up",
  insurer: "TATA AIG",
  policyNo: "P-1",
  client: { id: "c1", name: "Salman Patel", mobile: "9820732667", deleted: false },
  vehicle: { id: "v1", regNo: "MH04KD6738", makeModel: "CRETA" },
} as unknown as PolicyDto;
const withOverrides = (o: Record<string, unknown>) => ({ ...base, ...o }) as unknown as PolicyDto;

describe("dueLabel", () => {
  it("describes overdue, today, tomorrow and future days", () => {
    expect(dueLabel("2026-11-20", TODAY)).toEqual({ text: "Overdue by 5 days", tone: "overdue" });
    expect(dueLabel("2026-11-24", TODAY)).toEqual({ text: "Overdue by 1 day", tone: "overdue" });
    expect(dueLabel("2026-11-25", TODAY)).toEqual({ text: "Due today", tone: "soon" });
    expect(dueLabel("2026-11-26", TODAY)).toEqual({ text: "Due tomorrow", tone: "soon" });
    expect(dueLabel("2026-12-05", TODAY)).toEqual({ text: "Due in 10 days", tone: "later" });
  });
  it("says 'No due date' when missing", () => {
    expect(dueLabel(null, TODAY).text).toBe("No due date");
  });
});

describe("StatusBadge", () => {
  it("shows a readable label per status", () => {
    const labels: Record<string, string> = {
      follow_up: "Follow up",
      promised: "Promised",
      renewed: "Renewed",
      lost: "Lost",
      other: "Other",
    };
    for (const [status, label] of Object.entries(labels)) {
      render(<StatusBadge status={status as never} />);
      expect(screen.getByText(label)).toBeTruthy();
      cleanup();
    }
  });
});

describe("PolicyCard", () => {
  it("links to the policy and shows client, vehicle, insurer and due text", () => {
    render(<PolicyCard policy={base} today={TODAY} />);
    expect(screen.getByRole("link", { name: /salman patel/i }).getAttribute("href")).toBe(
      "/policies/p1",
    );
    expect(screen.getByText(/MH04KD6738/)).toBeTruthy();
    expect(screen.getByText(/TATA AIG/)).toBeTruthy();
    expect(screen.getByText("Due in 5 days")).toBeTruthy();
  });

  it("shows overdue text for a past due date", () => {
    render(<PolicyCard policy={withOverrides({ dueDate: "2026-11-20" })} today={TODAY} />);
    expect(screen.getByText("Overdue by 5 days")).toBeTruthy();
  });

  it("does not call a renewed or lost policy overdue (it just shows the date)", () => {
    for (const status of ["renewed", "lost"]) {
      render(
        <PolicyCard
          policy={withOverrides({ dueDate: "2026-10-26", renewalStatus: status })}
          today={TODAY}
        />,
      );
      expect(screen.queryByText(/overdue/i), status).toBeNull();
      expect(screen.getByText("Due 26 Oct 2026"), status).toBeTruthy();
      cleanup();
    }
  });

  it("shows Call and WhatsApp when the client has a phone", () => {
    render(<PolicyCard policy={base} today={TODAY} />);
    expect(screen.getByRole("link", { name: /call/i }).getAttribute("href")).toBe("tel:9820732667");
    expect(screen.getByRole("link", { name: /whatsapp/i }).getAttribute("href")).toBe(
      "https://wa.me/919820732667",
    );
  });

  it("shows no dead buttons when the client has no phone", () => {
    const p = withOverrides({
      client: { id: "c1", name: "No Phone", mobile: null, deleted: false },
    });
    render(<PolicyCard policy={p} today={TODAY} />);
    expect(screen.queryByRole("link", { name: /call/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /whatsapp/i })).toBeNull();
  });

  it("marks a deleted client and shows no contact buttons", () => {
    const p = withOverrides({
      client: { id: "c1", name: "Gone", mobile: "9820732667", deleted: true },
    });
    render(<PolicyCard policy={p} today={TODAY} />);
    expect(screen.getByText(/deleted client/i)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /call/i })).toBeNull();
  });

  it("wraps very long client names and copes with a missing vehicle", () => {
    const long = "B".repeat(300);
    const p = withOverrides({
      vehicle: null,
      client: { id: "c1", name: long, mobile: null, deleted: false },
    });
    render(<PolicyCard policy={p} today={TODAY} />);
    expect(screen.getByText(new RegExp(`^B{300}`)).className).toContain("break-words");
    expect(screen.getByText("No vehicle")).toBeTruthy();
  });

  it("makes the contact buttons at least 44px tall", () => {
    render(<PolicyCard policy={base} today={TODAY} />);
    expect(screen.getByRole("link", { name: /call/i }).className).toContain("min-h-11");
  });
});
