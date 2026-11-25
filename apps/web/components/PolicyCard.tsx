import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { telUrl, todayIso, whatsappUrl } from "@cm/shared";
import { dueLabel, formatDay } from "../lib/dueLabel";
import type { PolicyDto } from "../lib/policiesApi";
import { StatusBadge } from "./StatusBadge";

const action =
  "flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold";
const TONE = {
  overdue: "text-rose-600",
  soon: "text-amber-700",
  later: "text-slate-600",
  none: "text-slate-400",
} as const;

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
  const vehicleText = vehicle
    ? [vehicle.regNo, vehicle.makeModel].filter(Boolean).join(" · ") || "No vehicle"
    : "No vehicle";

  return (
    <li className="rounded-2xl bg-white p-3 shadow-sm">
      <Link href={`/policies/${policy.id}`} className="block min-h-11">
        <span className="block break-words text-base font-semibold text-slate-900">
          {client.name}
          {client.deleted && <span className="font-normal text-slate-500"> (deleted client)</span>}
        </span>
        <span className="block break-words text-sm text-slate-600">{vehicleText}</span>
        <span className="block break-words text-sm text-slate-500">
          {[policy.insurer, policy.policyNo].filter(Boolean).join(" · ")}
        </span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className={`text-sm font-semibold ${TONE[due.tone]}`}>{due.text}</span>
          <StatusBadge status={policy.renewalStatus} />
        </span>
      </Link>
      {(tel || wa) && (
        <div className="mt-2 flex gap-2">
          {tel && (
            <a href={tel} className={`${action} flex-1 bg-green-600 text-white`}>
              <Phone size={18} aria-hidden /> Call
            </a>
          )}
          {wa && (
            <a href={wa} className={`${action} flex-1 bg-teal text-white`}>
              <MessageCircle size={18} aria-hidden /> WhatsApp
            </a>
          )}
        </div>
      )}
    </li>
  );
}
