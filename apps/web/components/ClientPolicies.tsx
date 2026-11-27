"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listPolicies, type PolicyDto } from "../lib/policiesApi";
import { FileText, Plus } from "./icons";
import { PolicyCard } from "./PolicyCard";
import { Table, TableSkeleton } from "./Table";

/** The policies of one client as a table, with a button to add another. */
export function ClientPolicies({ clientId }: { clientId: string }) {
  const [items, setItems] = useState<PolicyDto[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listPolicies({ clientId, pageSize: 100 })
      .then((r) => setItems(r.items))
      .catch((e: Error) => setError(e.message));
  }, [clientId]);

  return (
    <section aria-label="Policies" className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-black text-ink">
          Policies
          {items && items.length > 0 && (
            <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-sm text-accent-ink tabular-nums">
              {items.length}
            </span>
          )}
        </h3>
        <Link
          href={`/policies/new?clientId=${encodeURIComponent(clientId)}`}
          className="btn btn-accent min-h-11 px-3 text-sm"
        >
          <Plus size={16} aria-hidden /> Add policy
        </Link>
      </div>
      {error && (
        <p role="alert" className="alert-error">
          {error}
        </p>
      )}
      {!items && !error && <TableSkeleton rows={3} />}
      {items && items.length === 0 && (
        <div className="card flex flex-col items-center px-6 py-10 text-center">
          <span className="mb-2 grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
            <FileText size={26} aria-hidden />
          </span>
          <p className="text-sm text-muted">No policies yet.</p>
        </div>
      )}
      {items && items.length > 0 && (
        <Table
          label="Policies of this client"
          layout="t-policies"
          headers={[
            { key: "client", label: "Client and vehicle" },
            { key: "insurer", label: "Insurer" },
            { key: "due", label: "Due" },
            { key: "premium", label: "Premium", align: "right" },
            { key: "status", label: "Status" },
            { key: "actions", label: "Contact", align: "right" },
          ]}
        >
          {items.map((p) => (
            <PolicyCard key={p.id} policy={p} />
          ))}
        </Table>
      )}
    </section>
  );
}
