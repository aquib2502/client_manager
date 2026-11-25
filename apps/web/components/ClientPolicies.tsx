"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { todayIso } from "@cm/shared";
import { vehicleLabel } from "../lib/vehicle";
import { dueLabel, formatDay } from "../lib/dueLabel";
import { listPolicies, type PolicyDto } from "../lib/policiesApi";
import { StatusBadge } from "./StatusBadge";

/** The policies of one client, with a button to add another. */
export function ClientPolicies({ clientId }: { clientId: string }) {
  const [items, setItems] = useState<PolicyDto[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listPolicies({ clientId })
      .then((r) => setItems(r.items))
      .catch((e: Error) => setError(e.message));
  }, [clientId]);

  const today = todayIso();
  return (
    <section aria-label="Policies" className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Policies</h3>
        <Link
          href={`/policies/new?clientId=${encodeURIComponent(clientId)}`}
          className="flex min-h-11 items-center gap-1 rounded-xl bg-navy px-3 text-sm font-semibold text-white"
        >
          <Plus size={16} aria-hidden /> Add policy
        </Link>
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      {items && items.length === 0 && <p className="text-sm text-slate-500">No policies yet.</p>}
      {items && items.length > 0 && (
        <ul className="space-y-2">
          {items.map((p) => {
            const closed = p.renewalStatus === "renewed" || p.renewalStatus === "lost";
            const due = dueLabel(p.dueDate, today);
            return (
              <li key={p.id}>
                <Link
                  href={`/policies/${p.id}`}
                  className="block min-h-11 rounded-xl bg-white p-3 shadow-sm"
                >
                  <span className="block break-words text-sm font-semibold">
                    {p.vehicle && vehicleLabel(p.vehicle) !== "No vehicle"
                      ? vehicleLabel(p.vehicle)
                      : p.insurer || "Policy"}
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${!closed && due.tone === "overdue" ? "text-rose-600" : "text-slate-500"}`}
                    >
                      {closed && p.dueDate ? `Due ${formatDay(p.dueDate)}` : due.text}
                    </span>
                    <StatusBadge status={p.renewalStatus} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
