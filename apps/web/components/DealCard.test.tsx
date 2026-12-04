// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { DealDto } from "../lib/dealsApi";
import { dealFixture } from "./dealFixture";
import { DealCard } from "./DealCard";

afterEach(cleanup);
const show = (over: Partial<DealDto> = {}) => render(<DealCard deal={dealFixture(over)} />);

describe("DealCard", () => {
  it("shows the vehicle, status, cost so far and seller of a car in stock", () => {
    show();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/deals/d1");
    expect(screen.getByText("MH01ZZ0001 · Sample Car")).toBeTruthy();
    expect(screen.getByText("In stock")).toBeTruthy();
    expect(screen.getByText("Cost so far")).toBeTruthy();
    expect(screen.getByText("Rs 1,05,000")).toBeTruthy();
    expect(screen.getByText(/Sample Seller/)).toBeTruthy();
  });

  it("shows a profit in green with a plus sign", () => {
    show({ status: "sold", profit: 20000 });
    const value = screen.getByText("+Rs 20,000");
    expect(value.className).toContain("text-ok");
  });

  it("shows a loss in red with a minus sign", () => {
    show({ status: "sold", profit: -500.5 });
    expect(screen.getByText("Loss")).toBeTruthy();
    expect(screen.getByText("-Rs 500.5").className).toContain("text-danger");
  });

  it("says when a sold deal has no profit yet", () => {
    show({ status: "sold", profit: null });
    expect(screen.getByText("Add prices")).toBeTruthy();
  });

  it("copes with a deal that has no vehicle text or parties, and wraps long names", () => {
    show({
      vehicle: { ...dealFixture().vehicle, regNo: null, makeModel: null },
      seller: null,
    });
    const title = screen.getByText("No vehicle");
    expect(title.className).toContain("break-words");
  });
});
