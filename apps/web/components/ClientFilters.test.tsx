// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listClients = vi.fn();
vi.mock("../lib/clientsApi", () => ({ listClients: (p: unknown) => listClients(p) }));

import { activeClientFilters, clientFilterParams, ClientFilters, NO_CLIENT_FILTERS } from "./ClientFilters";

beforeEach(() => listClients.mockResolvedValue({ items: [], total: 3 }));
afterEach(() => {
  cleanup();
  listClients.mockReset();
});

describe("client filter values", () => {
  it("sends only what was chosen", () => {
    expect(clientFilterParams(NO_CLIENT_FILTERS)).toEqual({});
    expect(
      clientFilterParams({ ...NO_CLIENT_FILTERS, phone: "none", renewal: "open", added: "month", sort: "newest" }),
    ).toEqual({ phone: "none", renewal: "open", added: "month", sort: "newest" });
    expect(
      clientFilterParams({ ...NO_CLIENT_FILTERS, added: "range", addedFrom: "2026-12-01" }),
    ).toEqual({ addedFrom: "2026-12-01" });
  });

  it("lists each filter in effect so it can be removed alone", () => {
    const labels = activeClientFilters({ ...NO_CLIENT_FILTERS, phone: "none", sort: "newest" }).map((f) => f.label);
    expect(labels).toEqual(["No mobile", "Newest first"]);
  });
});

describe("ClientFilters", () => {
  it("applies the chosen options when Show is tapped", async () => {
    const onChange = vi.fn();
    render(<ClientFilters value={NO_CLIENT_FILTERS} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /filters/i }));
    fireEvent.click(screen.getByRole("radio", { name: "No mobile" }));
    fireEvent.click(await screen.findByRole("button", { name: "Show 3" }));
    expect(onChange).toHaveBeenCalledWith({ ...NO_CLIENT_FILTERS, phone: "none" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("offers all four groups", () => {
    render(<ClientFilters value={NO_CLIENT_FILTERS} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /filters/i }));
    for (const label of [/^phone/i, /^renewal/i, /^added/i, /^sort/i]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
  });

  it("removes one filter from its chip", () => {
    const onChange = vi.fn();
    render(<ClientFilters value={{ ...NO_CLIENT_FILTERS, phone: "has", renewal: "open" }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove filter Has mobile" }));
    expect(onChange).toHaveBeenCalledWith({ ...NO_CLIENT_FILTERS, renewal: "open" });
  });
});
