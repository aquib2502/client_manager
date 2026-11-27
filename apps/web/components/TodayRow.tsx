"use client";

import Link from "next/link";
import { useState } from "react";
import { telUrl, todayIso, whatsappUrl } from "@cm/shared";
import { dueLabel, formatDay } from "../lib/dueLabel";
import { addFollowUp, type FollowUpPayload } from "../lib/policiesApi";
import type { TodayItem } from "../lib/todayApi";
import { vehicleLabel } from "../lib/vehicle";
import { FollowUpForm } from "./FollowUpForm";
import { BellRing, MessageCircle, NotebookPen, Phone } from "./icons";
import { DUE_TONE } from "./PolicyCard";
import { rowAction } from "./Table";

/** One policy to follow up, as a row of the work queue; the form opens inside the row. */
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

  async function save(payload: FollowUpPayload) {
    await addFollowUp(item.id, payload);
    setLogging(false);
    onChanged();
  }

  return (
    <div role="row" className={`t-row group ${logging ? "bg-surface-2" : ""}`}>
      <div role="cell" style={{ gridArea: "client" }}>
        <Link
          href={`/policies/${item.id}`}
          className="block break-words font-bold text-ink hover:text-primary hover:underline"
        >
          {client.name}
          {client.deleted && <span className="font-normal text-subtle"> (deleted client)</span>}
        </Link>
        <span className="block truncate text-sm text-muted">{vehicleLabel(vehicle)}</span>
      </div>
      <div role="cell" style={{ gridArea: "due" }} className="justify-self-end @3xl:justify-self-start">
        <span className={`text-sm font-bold ${DUE_TONE[due.tone]}`}>{due.text}</span>
      </div>
      <div role="cell" style={{ gridArea: "note" }} className="text-sm">
        {lastFollowUp?.note ? (
          <span className="line-clamp-2 break-words text-muted">
            <span className="font-bold text-ink">{formatDay(lastFollowUp.date)}:</span>{" "}
            {lastFollowUp.note}
          </span>
        ) : (
          <span className="hidden text-subtle @3xl:inline">No notes yet</span>
        )}
        {lastFollowUp?.nextReminderDate && (
          <span className="mt-0.5 flex items-center gap-1 text-xs font-bold text-info">
            <BellRing size={13} aria-hidden />
            <span>Reminder: {formatDay(lastFollowUp.nextReminderDate)}</span>
          </span>
        )}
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
        <button
          type="button"
          aria-expanded={logging}
          onClick={() => setLogging((v) => !v)}
          className={`btn min-h-11 border px-3 text-sm ${logging ? "border-primary bg-primary text-on-primary" : "border-line-strong bg-surface text-ink hover:bg-surface-2"}`}
        >
          <NotebookPen size={17} aria-hidden /> Log follow-up
        </button>
      </div>
      {logging && (
        <div role="cell" style={{ gridArea: "form" }} className="enter pt-3">
          <FollowUpForm onSubmit={save} today={today} embedded />
        </div>
      )}
    </div>
  );
}
