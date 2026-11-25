// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const addFollowUp = vi.fn();
vi.mock("../lib/policiesApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/policiesApi")>("../lib/policiesApi");
  return { ...actual, addFollowUp: (...args: unknown[]) => addFollowUp(...args) };
});

import { TodayRow } from "./TodayRow";
import type { TodayItem } from "../lib/todayApi";

afterEach(() => {
  cleanup();
  addFollowUp.mockReset();
});

const TODAY = "2026-11-25";
const base = {
  id: "p1",
  dueDate: "2026-11-20",
  renewalStatus: "follow_up",
  insurer: "TATA AIG",
  policyNo: "P-1",
  client: { id: "c1", name: "Salman Patel", mobile: "9820732667", deleted: false },
  vehicle: { id: "v1", regNo: "MH04KD6738", makeModel: "CRETA" },
  lastFollowUp: {
    id: "f1",
    policyId: "p1",
    date: "2026-11-18",
    note: "Said he will pay on Friday",
    outcome: "promised",
    nextReminderDate: "2026-11-24",
    createdAt: "",
  },
} as unknown as TodayItem;
const make = (o: Record<string, unknown>) => ({ ...base, ...o }) as unknown as TodayItem;

describe("TodayRow", () => {
  it("shows client, vehicle, due text, the last note and the reminder date", () => {
    render(<TodayRow item={base} today={TODAY} onChanged={vi.fn()} />);
    expect(screen.getByRole("link", { name: /salman patel/i }).getAttribute("href")).toBe(
      "/policies/p1",
    );
    expect(screen.getByText(/MH04KD6738/)).toBeTruthy();
    expect(screen.getByText("Overdue by 5 days")).toBeTruthy();
    expect(screen.getByText(/Said he will pay on Friday/)).toBeTruthy();
    expect(screen.getByText("Reminder: 24 Nov 2026")).toBeTruthy();
  });

  it("copes with no follow-up yet and no vehicle", () => {
    render(
      <TodayRow
        item={make({ lastFollowUp: null, vehicle: null })}
        today={TODAY}
        onChanged={vi.fn()}
      />,
    );
    expect(screen.queryByText(/reminder:/i)).toBeNull();
    expect(screen.getByText("No vehicle")).toBeTruthy();
  });

  it("has Call and WhatsApp for a client with a phone, at least 44px tall", () => {
    render(<TodayRow item={base} today={TODAY} onChanged={vi.fn()} />);
    const call = screen.getByRole("link", { name: /call/i });
    expect(call.getAttribute("href")).toBe("tel:9820732667");
    expect(call.className).toContain("min-h-11");
    expect(screen.getByRole("link", { name: /whatsapp/i }).getAttribute("href")).toBe(
      "https://wa.me/919820732667",
    );
  });

  it("shows no dead buttons for a client without a phone or a deleted client", () => {
    for (const client of [
      { id: "c1", name: "No Phone", mobile: null, deleted: false },
      { id: "c1", name: "Gone", mobile: "9820732667", deleted: true },
    ]) {
      render(<TodayRow item={make({ client })} today={TODAY} onChanged={vi.fn()} />);
      expect(screen.queryByRole("link", { name: /call/i })).toBeNull();
      expect(screen.queryByRole("link", { name: /whatsapp/i })).toBeNull();
      cleanup();
    }
  });

  it("wraps very long client names", () => {
    const long = "D".repeat(300);
    render(
      <TodayRow
        item={make({ client: { id: "c1", name: long, mobile: null, deleted: false } })}
        today={TODAY}
        onChanged={vi.fn()}
      />,
    );
    expect(screen.getByText(new RegExp(`^D{300}`)).className).toContain("break-words");
  });

  it("logs a follow-up from the row, then reports the change and closes the form", async () => {
    addFollowUp.mockResolvedValue({ id: "f2" });
    const onChanged = vi.fn();
    render(<TodayRow item={base} today={TODAY} onChanged={onChanged} />);
    expect(screen.queryByLabelText(/note/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /log follow-up/i }));
    fireEvent.change(screen.getByLabelText(/note/i), { target: { value: "Paid" } });
    fireEvent.click(screen.getByRole("button", { name: /^save/i }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(addFollowUp).toHaveBeenCalledWith("p1", { note: "Paid" });
    expect(screen.queryByLabelText(/note/i)).toBeNull();
  });

  it("submits only once when Save is tapped twice quickly", async () => {
    let finish!: () => void;
    addFollowUp.mockImplementation(() => new Promise<void>((res) => (finish = res)));
    render(<TodayRow item={base} today={TODAY} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /log follow-up/i }));
    fireEvent.change(screen.getByLabelText(/note/i), { target: { value: "x" } });
    const save = screen.getByRole("button", { name: /^save/i });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(addFollowUp).toHaveBeenCalledTimes(1);
    finish();
  });

  it("keeps the form open and shows the error when saving fails", async () => {
    addFollowUp.mockRejectedValue(new Error("Server trouble"));
    const onChanged = vi.fn();
    render(<TodayRow item={base} today={TODAY} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: /log follow-up/i }));
    fireEvent.change(screen.getByLabelText(/note/i), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: /^save/i }));
    expect(await screen.findByText("Server trouble")).toBeTruthy();
    expect(onChanged).not.toHaveBeenCalled();
  });
});
