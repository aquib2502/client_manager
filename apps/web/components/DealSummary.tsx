import type { DealSummaryDto } from "../lib/dealsApi";
import { formatMoney } from "../lib/format";

function Figure({ label, value, tone = "text-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-bold text-muted">{label}</p>
      <p className={`mt-1 text-xl font-black break-words tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export function DealSummary({
  summary,
  failed,
}: {
  summary: DealSummaryDto | null;
  failed?: boolean;
}) {
  if (!summary) {
    if (failed) return <p className="text-sm text-muted">Totals are not available right now.</p>;
    return (
      <div role="status" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <span className="sr-only">Loading totals...</span>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-20" />
        ))}
      </div>
    );
  }
  const { inStock, sold } = summary;
  return (
    <section aria-label="Totals">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="In stock" value={String(inStock.count)} />
        <Figure label="Money in stock" value={formatMoney(inStock.invested)} />
        <Figure label="Vehicles sold" value={String(sold.count)} />
        <Figure
          label={sold.profit < 0 ? "Total loss" : "Total profit"}
          value={`${sold.profit < 0 ? "-" : ""}${formatMoney(Math.abs(sold.profit))}`}
          tone={sold.profit < 0 ? "text-danger" : "text-ok"}
        />
      </div>
      {sold.withoutPrices > 0 && (
        <p className="mt-2 text-xs text-muted">
          {sold.withoutPrices} sold without prices, so not counted in the profit.
        </p>
      )}
    </section>
  );
}
