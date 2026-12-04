// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn();
vi.mock("../lib/clientsApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/clientsApi")>("../lib/clientsApi");
  return {
    ...actual,
    createClient: (p: unknown) => createClient(p),
    listClients: async () => ({ items: [], total: 0 }),
  };
});

import { ApiError } from "../lib/clientsApi";
import { DealForm } from "./DealForm";
import { dealFixture } from "./dealFixture";

afterEach(() => {
  cleanup();
  createClient.mockReset();
});

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

describe("DealForm", () => {
  it("needs a registration number or make/model", () => {
    const onSubmit = vi.fn();
    render(<DealForm onSubmit={onSubmit} />);
    save();
    expect(screen.getByText("Enter the registration number or make/model")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends only what was typed", async () => {
    const onSubmit = vi.fn(async () => {});
    render(<DealForm onSubmit={onSubmit} />);
    type("Make / model", "Sample Bike");
    fireEvent.click(screen.getByRole("button", { name: "Bike" }));
    type("Buy price", "45000");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]).toEqual([
      { vehicle: { makeModel: "Sample Bike", kind: "Bike" }, buyPrice: 45000 },
    ]);
  });

  it("creates a new seller once, even if saving fails the first time", async () => {
    createClient.mockResolvedValue({ id: "c-new" });
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    render(<DealForm onSubmit={onSubmit} />);
    type("Make / model", "Sample Car");
    fireEvent.click(screen.getByRole("button", { name: "+ New client" }));
    type("Name", "New Seller");
    fireEvent.click(screen.getByRole("button", { name: "Use this client" }));
    save();
    await screen.findByText("offline");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[1]![0]).toMatchObject({ sellerClientId: "c-new" });
  });

  it("shows server field errors next to the field", async () => {
    const onSubmit = vi.fn(async () => {
      throw new ApiError(400, "validation_error", "Check", { buyPrice: "Too large" });
    });
    render(<DealForm onSubmit={onSubmit} />);
    type("Make / model", "Sample Car");
    save();
    expect(await screen.findByText("Too large")).toBeTruthy();
  });

  it("saves once on a double tap", async () => {
    const onSubmit = vi.fn(() => new Promise<void>(() => {}));
    render(<DealForm onSubmit={onSubmit} />);
    type("Make / model", "Sample Car");
    save();
    fireEvent.submit(screen.getByLabelText("Make / model").closest("form")!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("when editing, clears what was emptied and keeps a typed walk-in seller untouched", async () => {
    const onSubmit = vi.fn(async () => {});
    render(<DealForm initial={dealFixture()} onSubmit={onSubmit} />);
    expect(screen.getByText("Sample Seller")).toBeTruthy();
    type("Buy price", "");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const payload = (onSubmit.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(payload.buyPrice).toBe("");
    expect(payload).not.toHaveProperty("sellerName");
    expect(payload).not.toHaveProperty("sellerClientId");
  });

  it("when editing, removing the seller clears it", async () => {
    const onSubmit = vi.fn(async () => {});
    render(<DealForm initial={dealFixture()} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove seller" }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect((onSubmit.mock.calls[0] as unknown as [object])[0]).toMatchObject({
      sellerClientId: "",
      sellerName: "",
      sellerMobile: "",
    });
  });
});
