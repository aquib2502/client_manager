// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FollowUpForm } from "./FollowUpForm";

afterEach(cleanup);

const TODAY = "2026-11-25";
const save = () => fireEvent.click(screen.getByRole("button", { name: /^save/i }));
const note = (text: string) =>
  fireEvent.change(screen.getByLabelText(/note/i), { target: { value: text } });
const saveButton = () => screen.getByRole("button", { name: /sav/i }) as HTMLButtonElement;

describe("FollowUpForm", () => {
  it("keeps Save disabled until something is entered", () => {
    render(<FollowUpForm today={TODAY} onSubmit={vi.fn()} />);
    expect(saveButton().disabled).toBe(true);
    note("Called, will pay Friday");
    expect(saveButton().disabled).toBe(false);
  });

  it("submits just the note when only a note is given", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<FollowUpForm today={TODAY} onSubmit={onSubmit} />);
    note("  Will renew next week  ");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ note: "Will renew next week" });
  });

  it("sends the chosen outcome and a +3 days reminder", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<FollowUpForm today={TODAY} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Promised" }));
    fireEvent.click(screen.getByRole("button", { name: "+3 days" }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0]).toEqual({
      outcome: "promised",
      nextReminderDate: "2026-11-28",
    });
  });

  it("offers Tomorrow and +1 week shortcuts", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<FollowUpForm today={TODAY} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Tomorrow" }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0].nextReminderDate).toBe("2026-11-26");
    cleanup();

    const again = vi.fn().mockResolvedValue(undefined);
    render(<FollowUpForm today={TODAY} onSubmit={again} />);
    fireEvent.click(screen.getByRole("button", { name: "+1 week" }));
    save();
    await waitFor(() => expect(again).toHaveBeenCalled());
    expect(again.mock.calls[0]![0].nextReminderDate).toBe("2026-12-02");
  });

  it("lets a chosen outcome or shortcut be tapped again to clear it", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<FollowUpForm today={TODAY} onSubmit={onSubmit} />);
    const lost = screen.getByRole("button", { name: "Lost" });
    fireEvent.click(lost);
    expect(lost.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(lost);
    expect(lost.getAttribute("aria-pressed")).toBe("false");
    expect(saveButton().disabled).toBe(true);
  });

  it("rejects a reminder date in the past and does not submit", async () => {
    const onSubmit = vi.fn();
    render(<FollowUpForm today={TODAY} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/reminder date/i), { target: { value: "2026-11-01" } });
    save();
    expect(await screen.findByText(/cannot be before/i)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits once on a double tap and clears the form after success", async () => {
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((res) => (finish = res)));
    render(<FollowUpForm today={TODAY} onSubmit={onSubmit} />);
    note("Called");
    save();
    await waitFor(() => expect(saveButton().disabled).toBe(true));
    fireEvent.click(saveButton());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() =>
      expect((screen.getByLabelText(/note/i) as HTMLTextAreaElement).value).toBe(""),
    );
    expect(saveButton().disabled).toBe(true); // nothing entered, so another tap cannot add a blank entry
  });

  it("shows the error and keeps what was typed when saving fails", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("Server trouble"));
    render(<FollowUpForm today={TODAY} onSubmit={onSubmit} />);
    note("Important note");
    save();
    expect(await screen.findByText("Server trouble")).toBeTruthy();
    expect((screen.getByLabelText(/note/i) as HTMLTextAreaElement).value).toBe("Important note");
    expect(saveButton().disabled).toBe(false);
  });
});

describe("FollowUpForm on a page with several forms", () => {
  it("gives each form its own field ids so labels point at the right field", () => {
    render(
      <>
        <FollowUpForm today={TODAY} onSubmit={vi.fn()} />
        <FollowUpForm today={TODAY} onSubmit={vi.fn()} />
      </>,
    );
    const notes = screen.getAllByLabelText(/^note/i) as HTMLTextAreaElement[];
    expect(notes).toHaveLength(2);
    expect(notes[0]!.id).not.toBe(notes[1]!.id);
    const reminders = screen.getAllByLabelText(/reminder date/i) as HTMLInputElement[];
    expect(reminders).toHaveLength(2);
    expect(reminders[0]!.id).not.toBe(reminders[1]!.id);
  });
});
