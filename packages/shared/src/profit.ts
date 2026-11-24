export interface ProfitInput {
  sellPrice: number | null;
  buyPrice: number | null;
  expenses: number[];
}

/** profit = sell - buy - sum(expenses); null until both prices are known. */
export function calcProfit({ sellPrice, buyPrice, expenses }: ProfitInput): number | null {
  if (sellPrice === null || buyPrice === null) return null;
  const spent = expenses.reduce((sum, e) => sum + e, 0);
  return sellPrice - buyPrice - spent;
}
