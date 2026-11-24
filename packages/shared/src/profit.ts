export interface ProfitInput {
  sellPrice: number | null;
  buyPrice: number | null;
  expenses: number[];
}

const toPaise = (rupees: number) => Math.round(rupees * 100);

/** profit = sell - buy - sum(expenses), exact to 2 decimals; null until both prices are known. */
export function calcProfit({ sellPrice, buyPrice, expenses }: ProfitInput): number | null {
  if (sellPrice === null || buyPrice === null) return null;
  const spent = expenses.reduce((sum, e) => sum + toPaise(e), 0);
  return (toPaise(sellPrice) - toPaise(buyPrice) - spent) / 100;
}
