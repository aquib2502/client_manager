// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DealSummary } from "./DealSummary";

afterEach(cleanup);

describe("DealSummary", () => {
  it("shows stock, money invested, sold count and profit", () => {
    render(
      <DealSummary
        summary={{
          inStock: { count: 3, invested: 250000 },
          sold: { count: 2, profit: -1500, withoutPrices: 1 },
        }}
      />,
    );
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("Rs 2,50,000")).toBeTruthy();
    expect(screen.getByText("-Rs 1,500")).toBeTruthy();
    expect(screen.getByText(/1 sold without prices/)).toBeTruthy();
  });

  it("shows placeholders while loading and a message when it failed", () => {
    const { rerender } = render(<DealSummary summary={null} />);
    expect(screen.getByRole("status")).toBeTruthy();
    rerender(<DealSummary summary={null} failed />);
    expect(screen.getByText(/Totals are not available/)).toBeTruthy();
  });
});
