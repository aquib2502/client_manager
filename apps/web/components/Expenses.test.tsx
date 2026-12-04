// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todayIso } from "@cm/shared";
import { ExpenseForm } from "./ExpenseForm";
import { ExpenseList } from "./ExpenseList";

afterEach(cleanup);
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const add = () => fireEvent.click(screen.getByRole("button", { name: /Add expense|Adding/ }));

describe("ExpenseForm", () => {
  it("needs an amount", () => {
    const onAdd = vi.fn();
    render(<ExpenseForm onAdd={onAdd} />);
    add();
    expect(screen.getByText("Enter an amount")).toBeTruthy();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("sends amount, today's date, category and note, then clears", async () => {
    const onAdd = vi.fn(async () => {});
    render(<ExpenseForm onAdd={onAdd} />);
    type("Amount", "1500.50");
    fireEvent.click(screen.getByRole("button", { name: "Paint" }));
    type("Note", "bumper");
    add();
    await waitFor(() => expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe(""));
    expect(onAdd.mock.calls[0]).toEqual([
      { amount: "1500.50", date: todayIso(), category: "Paint", note: "bumper" },
    ]);
  });

  it("lets a chosen category be switched off", async () => {
    const onAdd = vi.fn(async () => {});
    render(<ExpenseForm onAdd={onAdd} />);
    type("Amount", "10");
    fireEvent.click(screen.getByRole("button", { name: "Repair" }));
    fireEvent.click(screen.getByRole("button", { name: "Repair" }));
    add();
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect((onAdd.mock.calls[0] as unknown as [{ category: string }])[0].category).toBe("");
  });

  it("adds once on a double tap and keeps what was typed when it fails", async () => {
    let fail!: (e: Error) => void;
    const onAdd = vi.fn(() => new Promise<void>((_, reject) => (fail = reject)));
    render(<ExpenseForm onAdd={onAdd} />);
    type("Amount", "10");
    add();
    add();
    expect(onAdd).toHaveBeenCalledTimes(1);
    fail(new Error("offline"));
    expect(await screen.findByText("offline")).toBeTruthy();
    expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("10");
  });
});

describe("ExpenseList", () => {
  const items = [
    { id: "e1", dealId: "d1", date: "2026-11-02", amount: 1200, category: "Repair", note: "clutch" },
  ];

  it("deletes only after a second tap", () => {
    const onDelete = vi.fn();
    render(<ExpenseList items={items} onDelete={onDelete} />);
    expect(screen.getByText("Rs 1,200")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete expense" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete expense" }));
    expect(onDelete).toHaveBeenCalledWith("e1");
  });

  it("says when there are none", () => {
    render(<ExpenseList items={[]} onDelete={() => {}} />);
    expect(screen.getByText("No expenses yet.")).toBeTruthy();
  });
});
