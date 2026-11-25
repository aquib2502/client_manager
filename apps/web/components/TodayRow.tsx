"use client";

import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { telUrl, todayIso, whatsappUrl } from "@cm/shared";
import { dueLabel, formatDay } from "../lib/dueLabel";
import { addFollowUp, type FollowUpPayload } from "../lib/policiesApi";
import type { TodayItem } from "../lib/todayApi";
import { FollowUpForm } from "./FollowUpForm";

const action =
  "flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold";
const TONE = {
  overdue: "text-rose-600",
  soon: "text-amber-700",
  later: "text-slate-600",
  none: "text-slate-400",
} as const;

export function TodayRow({
  item,
  today,
  onChanged,
}: {
  item: TodayItem;
  today?: string;
  onChanged: () => void;
}) {
  const [logging, setLogging] = useState(false);
  const { client, vehicle, lastFollowUp } = item;
  const reachable = Boolean(client.mobile) && !client.deleted;
  const tel = reachable ? telUrl(client.mobile!) : null;
  const wa = reachable ? whatsappUrl(client.mobile!) : null;
  const due = dueLabel(item.dueDate, today ?? todayIso());
  const vehicleText = vehicle
    ? [vehicle.regNo, vehicle.makeModel].filter(Boolean).join(" · ") || "No vehicle"
    : "No vehicle";

  async function save(payload: FollowUpPayload) {
    await addFollowUp(item.id, payload);
    setLogging(false);
    onChanged();
  }

  return (
    <li className="rounded-2xl bg-white p-3 shadow-sm">
      <Link href={`/policies/${item.id}`} className="block min-h-11">
        <span className="block break-words text-base font-semibold text-slate-900">
          {client.name}
          {client.deleted && <span className="font-normal text-slate-500"> (deleted client)</span>}
        </span>
        <span className="block break-words text-sm text-slate-600">{vehicleText}</span>
        <span className={`block text-sm font-semibold ${TONE[due.tone]}`}>{due.text}</span>
        {lastFollowUp?.note && (
          <span className="mt-1 block break-words text-sm text-slate-500 italic">
            {formatDay(lastFollowUp.date)}: {lastFollowUp.note}
          </span>
        )}
        {lastFollowUp?.nextReminderDate && (
          <span className="block text-xs font-medium text-slate-500">
            Reminder: {formatDay(lastFollowUp.nextReminderDate)}
          </span>
        )}
      </Link>

      <div className="mt-2 flex flex-wrap gap-2">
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
        <button
          type="button"
          aria-expanded={logging}
          onClick={() => setLogging((v) => !v)}
          className={`${action} flex-1 border border-slate-300 bg-white text-navy`}
        >
          Log follow-up
        </button>
      </div>

      {logging && (
        <div className="mt-3">
          <FollowUpForm onSubmit={save} today={today} />
        </div>
      )}
    </li>
  );
}
