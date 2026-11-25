// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FollowUpList } from "./FollowUpList";
import type { FollowUpDto } from "../lib/policiesApi";

afterEach(cleanup);

const item = (over: Partial<FollowUpDto>): FollowUpDto => ({
  id: "f1",
  policyId: "p1",
  date: "2026-11-20",
  note: null,
  outcome: null,
  nextReminderDate: null,
  createdAt: "",
  ...over,
});

describe("FollowUpList", () => {
  it("says there are no follow-ups yet", () => {
    render(<FollowUpList items={[]} onDelete={vi.fn()} />);
    expect(screen.getByText(/no follow-ups yet/i)).toBeTruthy();
  });

  it("shows date, outcome, note and next reminder, in the order given", () => {
    render(
      <FollowUpList
        items={[
          item({
            id: "a",
            date: "2026-11-24",
            note: "second",
            outcome: "promised",
            nextReminderDate: "2026-12-02",
          }),
          item({ id: "b", date: "2026-11-20", note: "first", outcome: "no_answer" }),
        ]}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText("24 Nov 2026")).toBeTruthy();
    expect(screen.getByText("Promised")).toBeTruthy();
    expect(screen.getByText("No answer")).toBeTruthy();
    expect(screen.getByText("Next: 2 Dec 2026")).toBeTruthy();
    const notes = screen.getAllByText(/first|second/).map((n) => n.textContent);
    expect(notes).toEqual(["second", "first"]);
  });

  it("keeps long notes inside the card", () => {
    render(<FollowUpList items={[item({ note: "x".repeat(400) })]} onDelete={vi.fn()} />);
    expect(screen.getByText("x".repeat(400)).className).toContain("break-words");
  });

  it("needs a second tap before deleting", () => {
    const onDelete = vi.fn();
    render(<FollowUpList items={[item({ id: "z9", note: "n" })]} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: /^delete/i }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /tap again/i }));
    expect(onDelete).toHaveBeenCalledWith("z9");
  });
});
