import type { DealDto } from "../lib/dealsApi";
import { formatMoney } from "../lib/format";
import { signedMoney } from "./DealCard";

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink tabular-nums">{value}</dd>
    </div>
  );
}

export function ProfitCard({ deal }: { deal: DealDto }) {
  const loss = deal.profit !== null && deal.profit < 0;
  return (
    <section aria-label="Profit" className="card p-4 sm:p-5">
      {deal.profit === null ? (
        <>
          <dl>
            <Line label="Cost so far" value={formatMoney(deal.costSoFar)} />
          </dl>
          <p className="mt-2 text-sm text-muted">
            Profit shows once sold and both prices are entered.
          </p>
        </>
      ) : (
        <dl className="space-y-1.5">
          <Line label="Sold" value={formatMoney(deal.sellPrice)} />
          <Line label="Bought" value={`- ${formatMoney(deal.buyPrice)}`} />
          <Line label="Expenses" value={`- ${formatMoney(deal.expensesTotal)}`} />
          <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
            <dt className="font-bold text-ink">{loss ? "Loss" : "Profit"}</dt>
            <dd className={`text-2xl font-black tabular-nums ${loss ? "text-danger" : "text-ok"}`}>
              {signedMoney(deal.profit)}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
