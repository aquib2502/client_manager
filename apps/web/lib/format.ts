export function formatMoney(amount: number | null): string {
  if (amount === null) return "-";
  return `Rs ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
