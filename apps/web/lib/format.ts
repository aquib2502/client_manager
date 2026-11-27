export function formatMoney(amount: number | null): string {
  if (amount === null) return "-";
  return `Rs ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Short Indian-style rupee amount for charts and KPI cards: 950, 12.4K, 3.2L, 1.1Cr. */
export function formatRupeesShort(amount: number): string {
  const abs = Math.abs(amount);
  const fmt = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(1).replace(/\.0$/, ""));
  if (abs >= 1e7) return `₹${fmt(amount / 1e7)}Cr`;
  if (abs >= 1e5) return `₹${fmt(amount / 1e5)}L`;
  if (abs >= 1e3) return `₹${fmt(amount / 1e3)}K`;
  return `₹${Math.round(amount)}`;
}

/** Full rupee amount without decimals: ₹1,24,500 */
export function formatRupees(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11" -> "Nov" (with the year when asked: "Nov 26") */
export function monthLabel(key: string, withYear = false): string {
  const [y, m] = key.split("-");
  const name = MONTH_SHORT[Number(m) - 1] ?? "?";
  return withYear ? `${name} ${y!.slice(2)}` : name;
}
