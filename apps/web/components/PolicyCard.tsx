import Link from "next/link";
import { telUrl, todayIso, whatsappUrl } from "@cm/shared";
import { dueLabel, formatDay } from "../lib/dueLabel";
import { formatRupees } from "../lib/format";
import type { PolicyDto } from "../lib/policiesApi";
import { vehicleLabel } from "../lib/vehicle";
import { MessageCircle, Phone } from "./icons";
import { StatusBadge } from "./StatusBadge";
import { rowAction } from "./Table";

export const DUE_TONE = {
  overdue: "text-danger",
  soon: "text-warn",
  later: "text-muted",
  none: "text-subtle",
} as const;

const DOT = {
  overdue: "bg-danger",
  soon: "bg-accent",
  later: "bg-c-green",
  none: "bg-line-strong",
} as const;

/** One policy as a table row; the whole row opens the policy. */
export function PolicyCard({ policy, today }: { policy: PolicyDto; today?: string }) {
  const { client, vehicle } = policy;
  const reachable = Boolean(client.mobile) && !client.deleted;
  const tel = reachable ? telUrl(client.mobile!) : null;
  const wa = reachable ? whatsappUrl(client.mobile!) : null;
  const closed = policy.renewalStatus === "renewed" || policy.renewalStatus === "lost";
  // A renewed or lost policy is finished: show its date, not an alarming "overdue".
  const due =
    closed && policy.dueDate
      ? { text: `Due ${formatDay(policy.dueDate)}`, tone: "none" as const }
      : dueLabel(policy.dueDate, today ?? todayIso());

  return (
    <div role="row" className="t-row group">
      <div role="cell" style={{ gridArea: "client" }}>
        <Link
          href={`/policies/${policy.id}`}
          className="row-link block break-words font-bold text-ink group-hover:text-primary"
        >
          {client.name}
          {client.deleted && <span className="font-normal text-subtle"> (deleted client)</span>}
        </Link>
        <span className="block truncate text-sm text-muted">{vehicleLabel(vehicle)}</span>
      </div>
      <div role="cell" style={{ gridArea: "insurer" }} className="hidden text-sm @3xl:block">
        <span className="block truncate text-ink">
          {policy.insurer ?? <span className="text-subtle">-</span>}
        </span>
        {policy.policyNo && (
          <span className="block truncate text-xs text-subtle tabular-nums">{policy.policyNo}</span>
        )}
      </div>
      <div role="cell" style={{ gridArea: "due" }} className="flex items-center gap-2">
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${DOT[due.tone]}`} />
        <span className={`text-sm font-bold ${DUE_TONE[due.tone]}`}>{due.text}</span>
      </div>
      <div
        role="cell"
        style={{ gridArea: "premium" }}
        className="hidden text-right text-sm font-bold text-ink tabular-nums @3xl:block"
      >
        {policy.grossPremium !== null ? (
          formatRupees(policy.grossPremium)
        ) : (
          <span className="font-normal text-subtle">-</span>
        )}
      </div>
      <div role="cell" style={{ gridArea: "status" }} className="justify-self-end @3xl:justify-self-start">
        <StatusBadge status={policy.renewalStatus} />
      </div>
      <div role="cell" style={{ gridArea: "actions" }} className="flex items-center justify-end gap-1.5">
        {tel && (
          <a href={tel} aria-label="Call" title="Call" className={`${rowAction} bg-primary text-on-primary`}>
            <Phone size={18} aria-hidden />
          </a>
        )}
        {wa && (
          <a href={wa} aria-label="WhatsApp" title="WhatsApp" className={`${rowAction} bg-whatsapp text-white`}>
            <MessageCircle size={19} aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}
