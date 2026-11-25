// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listClients = vi.fn();
vi.mock("../lib/clientsApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/clientsApi")>("../lib/clientsApi");
  return { ...actual, listClients: (p: unknown) => listClients(p) };
});

import { ClientPicker, type PickedClient } from "./ClientPicker";

beforeEach(() => listClients.mockResolvedValue({ items: [], total: 0 }));
afterEach(() => {
  cleanup();
  listClients.mockReset();
});

const client = (id: string, name: string, mobile: string | null = "9820732667") => ({
  id,
  name,
  mobile,
  altMobile: null,
  email: null,
  address: null,
  notes: null,
  createdAt: "",
  updatedAt: "",
});

describe("ClientPicker", () => {
  it("shows matches for a search and reports the chosen client", async () => {
    listClients.mockResolvedValue({ items: [client("c1", "Salman Patel")], total: 1 });
    const onChange = vi.fn();
    render(<ClientPicker value={null} onChange={onChange} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "salman" } });
    fireEvent.click(await screen.findByRole("button", { name: /salman patel/i }));
    expect(onChange).toHaveBeenCalledWith({
      kind: "existing",
      id: "c1",
      name: "Salman Patel",
      mobile: "9820732667",
    });
    expect(listClients).toHaveBeenCalledWith({ q: "salman" });
  });

  it("says so when nothing matches", async () => {
    render(<ClientPicker value={null} onChange={vi.fn()} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(await screen.findByText(/no clients found/i)).toBeTruthy();
  });

  it("shows the chosen client with a Change button that clears it", () => {
    const onChange = vi.fn();
    const value: PickedClient = { kind: "existing", id: "c1", name: "Salman Patel", mobile: null };
    render(<ClientPicker value={value} onChange={onChange} />);
    expect(screen.getByText("Salman Patel")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /change/i }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("asks for a name before using a new client", () => {
    const onChange = vi.fn();
    render(<ClientPicker value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /new client/i }));
    fireEvent.click(screen.getByRole("button", { name: /use this client/i }));
    expect(screen.getByText("Enter a name")).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reports a new client with its name and phone", () => {
    const onChange = vi.fn();
    render(<ClientPicker value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /new client/i }));
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: "Asha" } });
    fireEvent.change(screen.getByLabelText(/mobile/i), { target: { value: "98207 32667" } });
    fireEvent.click(screen.getByRole("button", { name: /use this client/i }));
    expect(onChange).toHaveBeenCalledWith({ kind: "new", name: "Asha", mobile: "98207 32667" });
  });

  it("wraps very long client names", async () => {
    const long = "C".repeat(300);
    listClients.mockResolvedValue({ items: [client("c9", long)], total: 1 });
    render(<ClientPicker value={null} onChange={vi.fn()} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ccc" } });
    const row = await screen.findByRole("button", { name: new RegExp(`^C{300}`) });
    expect(row.innerHTML).toContain("break-words");
  });
});
