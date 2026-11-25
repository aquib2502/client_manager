// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const findDuplicates = vi.fn();
vi.mock("../lib/clientsApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/clientsApi")>("../lib/clientsApi");
  return { ...actual, findDuplicates: (m: string) => findDuplicates(m) };
});
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { ClientForm } from "./ClientForm";
import { ApiError } from "../lib/clientsApi";

beforeEach(() => findDuplicates.mockResolvedValue([]));
afterEach(() => {
  cleanup();
  findDuplicates.mockReset();
});

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("ClientForm", () => {
  it("shows 'Name is required' and does not submit an empty name", async () => {
    const onSubmit = vi.fn();
    render(<ClientForm onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText("Name is required")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits just the name when nothing else is filled", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ClientForm onSubmit={onSubmit} />);
    type(/^name/i, "Asha");
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual({ name: "Asha" });
  });

  it("keeps 'More details' hidden until toggled", () => {
    render(<ClientForm onSubmit={vi.fn()} />);
    expect(screen.queryByLabelText(/email/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /more details/i }));
    expect(screen.getByLabelText(/email/i)).toBeTruthy();
  });

  it("opens More details automatically when editing a client that has them", () => {
    render(<ClientForm initial={{ name: "A", email: "a@b.co" }} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText(/email/i)).toBeTruthy();
  });

  it("shows a server field error under Mobile", async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        new ApiError(400, "validation_error", "bad", { mobile: "Enter a valid phone number" }),
      );
    render(<ClientForm onSubmit={onSubmit} />);
    type(/^name/i, "Asha");
    type(/mobile/i, "9820732667");
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText("Enter a valid phone number")).toBeTruthy();
  });

  it("shows a non-blocking duplicate hint and still saves", async () => {
    findDuplicates.mockResolvedValue([{ id: "x1", name: "Old Asha", mobile: "9820732667" }]);
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ClientForm onSubmit={onSubmit} />);
    type(/^name/i, "Asha");
    type(/mobile/i, "98207 32667");
    fireEvent.blur(screen.getByLabelText(/mobile/i));
    expect(await screen.findByText(/possible duplicate/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /old asha/i }).getAttribute("href")).toBe(
      "/clients/x1",
    );
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it("does not look for duplicates of the client being edited", async () => {
    findDuplicates.mockResolvedValue([{ id: "me", name: "Me", mobile: "9820732667" }]);
    render(
      <ClientForm initial={{ name: "Me", mobile: "9820732667" }} selfId="me" onSubmit={vi.fn()} />,
    );
    fireEvent.blur(screen.getByLabelText(/mobile/i));
    await waitFor(() => expect(findDuplicates).toHaveBeenCalled());
    expect(screen.queryByText(/possible duplicate/i)).toBeNull();
  });

  it("disables Save while saving so it cannot double submit", async () => {
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((res) => (finish = res)));
    render(<ClientForm onSubmit={onSubmit} />);
    type(/^name/i, "Asha");
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: /saving/i }) as HTMLButtonElement).disabled).toBe(
        true,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: /saving/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    finish();
  });

  it("stays locked after a successful save (the page is still navigating away)", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ClientForm onSubmit={onSubmit} />);
    type(/^name/i, "Asha");
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    const button = screen.getByRole("button", { name: /sav/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("unlocks again when saving fails so the user can retry", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("boom"));
    render(<ClientForm onSubmit={onSubmit} />);
    type(/^name/i, "Asha");
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText("boom")).toBeTruthy();
    expect((screen.getByRole("button", { name: /save/i }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });
});
