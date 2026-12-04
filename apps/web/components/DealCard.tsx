import Link from "next/link";
import { formatDay } from "../lib/dueLabel";
import type { DealDto } from "../lib/dealsApi";
import { formatMoney } from "../lib/format";
import { vehicleLabel } from "../lib/vehicle";

/** "+Rs 20,000" / "-Rs 500": the sign goes before the currency. */
export const signedMoney = (n: number) => `${n < 0 ? "-" : "+"}${formatMoney(Math.abs(n))}`;

export function DealStatusBadge({ status }: { status: DealDto["status"] }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${status === "sold" ? "bg-ok-soft text-ok" : "bg-info-soft text-info"}`}
    >
      {status === "sold" ? "Sold" : "In stock"}
    </span>
  );
}

export function DealCard({ deal }: { deal: DealDto }) {
  const sold = deal.status === "sold";
  const loss = sold && deal.profit !== null && deal.profit < 0;
  const parties = [
    deal.seller?.name && `From ${deal.seller.name}`,
    deal.buyer?.name && `To ${deal.buyer.name}`,
  ].filter(Boolean);
  const date = sold ? deal.sellDate : deal.buyDate;

  return (
    <Link href={`/deals/${deal.id}`} className="card card-link flex flex-col gap-3 p-4">
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 font-bold break-words text-ink">{vehicleLabel(deal.vehicle)}</span>
        <DealStatusBadge status={deal.status} />
      </span>
      {parties.length > 0 && (
        <span className="text-sm break-words text-muted">{parties.join(" · ")}</span>
      )}
      <span className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-3">
        <span className="text-xs text-muted">
          {date && `${sold ? "Sold" : "Bought"} ${formatDay(date)}`}
          {!sold && deal.buyPrice !== null && (
            <span className="block">Paid {formatMoney(deal.buyPrice)}</span>
          )}
        </span>
        <span className="text-right">
          <span className="block text-xs text-muted">
            {!sold ? "Cost so far" : loss ? "Loss" : "Profit"}
          </span>
          {!sold ? (
            <span className="block text-lg font-bold text-ink tabular-nums">
              {formatMoney(deal.costSoFar)}
            </span>
          ) : deal.profit === null ? (
            <span className="block font-bold text-subtle">Add prices</span>
          ) : (
            <span className={`block text-lg font-bold tabular-nums ${loss ? "text-danger" : "text-ok"}`}>
              {signedMoney(deal.profit)}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}
