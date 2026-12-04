// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { dealFixture } from "./dealFixture";
import { ProfitCard } from "./ProfitCard";

afterEach(cleanup);

describe("ProfitCard", () => {
  it("shows sold, bought, expenses and the profit", () => {
    render(
      <ProfitCard deal={dealFixture({ status: "sold", sellPrice: 130000, profit: 25000 })} />,
    );
    expect(screen.getByText("Rs 1,30,000")).toBeTruthy();
    expect(screen.getByText("- Rs 1,00,000")).toBeTruthy();
    expect(screen.getByText("- Rs 5,000")).toBeTruthy();
    expect(screen.getByText("+Rs 25,000").className).toContain("text-ok");
  });

  it("calls a negative result a loss", () => {
    render(<ProfitCard deal={dealFixture({ status: "sold", sellPrice: 90000, profit: -15000 })} />);
    expect(screen.getByText("Loss")).toBeTruthy();
    expect(screen.getByText("-Rs 15,000").className).toContain("text-danger");
  });

  it("explains why there is no profit yet", () => {
    render(<ProfitCard deal={dealFixture()} />);
    expect(screen.getByText("Profit shows once sold and both prices are entered.")).toBeTruthy();
  });
});
