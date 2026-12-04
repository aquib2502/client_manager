// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todayIso } from "@cm/shared";

vi.mock("../lib/clientsApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/clientsApi")>("../lib/clientsApi");
  return { ...actual, listClients: async () => ({ items: [], total: 0 }) };
});

import { dealFixture } from "./dealFixture";
import { SaleForm } from "./SaleForm";

afterEach(cleanup);

describe("SaleForm", () => {
  it("marks as sold today even with no price or buyer", async () => {
    const onSubmit = vi.fn(async () => {});
    render(<SaleForm deal={dealFixture()} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark as sold" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]).toEqual([{ status: "sold", sellDate: todayIso() }]);
  });

  it("edits an existing sale and clears an emptied price", async () => {
    const onSubmit = vi.fn(async () => {});
    render(
      <SaleForm
        deal={dealFixture({ status: "sold", sellPrice: 130000, sellDate: "2026-11-20" })}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.change(screen.getByLabelText("Sell price"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]).toEqual([
      { status: "sold", sellDate: "2026-11-20", sellPrice: "" },
    ]);
  });

  it("refuses a bad price, and saves once on a double tap", async () => {
    const onSubmit = vi.fn(() => new Promise<void>(() => {}));
    render(<SaleForm deal={dealFixture()} onSubmit={onSubmit} />);
    const price = screen.getByLabelText("Sell price");
    fireEvent.change(price, { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Mark as sold" }));
    expect(screen.getByText("Enter a number")).toBeTruthy();
    fireEvent.change(price, { target: { value: "5" } });
    fireEvent.submit(price.closest("form")!);
    fireEvent.submit(price.closest("form")!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
