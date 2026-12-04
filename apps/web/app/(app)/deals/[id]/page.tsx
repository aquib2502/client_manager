"use client";

import { telUrl, whatsappUrl } from "@cm/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AppHeader } from "../../../../components/AppHeader";
import { DealStatusBadge } from "../../../../components/DealCard";
import { ExpenseForm } from "../../../../components/ExpenseForm";
import { ExpenseList } from "../../../../components/ExpenseList";
import { MessageCircle, Pencil, Phone, Trash2 } from "../../../../components/icons";
import { PhotoGrid } from "../../../../components/PhotoGrid";
import { ProfitCard } from "../../../../components/ProfitCard";
import { SaleForm } from "../../../../components/SaleForm";
import { UndoToast } from "../../../../components/UndoToast";
import {
  addExpense,
  deleteDeal,
  deleteExpense,
  getDeal,
  restoreDeal,
  updateDeal,
  type DealDetail,
  type DealPayload,
  type ExpensePayload,
  type Party,
} from "../../../../lib/dealsApi";
import { formatDay } from "../../../../lib/dueLabel";
import { formatMoney } from "../../../../lib/format";
import { vehicleLabel } from "../../../../lib/vehicle";

function PartyLine({ title, party }: { title: string; party: Party | null }) {
  if (!party) return null;
  const reachable = party.mobile && !party.deleted;
  const tel = reachable ? telUrl(party.mobile!) : null;
  const wa = reachable ? whatsappUrl(party.mobile!) : null;
  return (
    <div>
      <p className="text-xs font-medium text-muted">{title}</p>
      <p className="font-bold break-words text-ink">
        {party.clientId && !party.deleted ? (
          <Link href={`/clients/${party.clientId}`} className="underline underline-offset-4">
            {party.name}
          </Link>
        ) : (
          (party.name ?? "No name")
        )}
        {party.deleted && <span className="font-normal text-subtle"> (deleted client)</span>}
      </p>
      {party.mobile && <p className="font-mono text-sm text-muted">{party.mobile}</p>}
      {(tel || wa) && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {tel && (
            <a href={tel} className="btn btn-primary">
              <Phone size={18} aria-hidden /> Call
            </a>
          )}
          {wa && (
            <a href={wa} className="btn btn-whatsapp">
              <MessageCircle size={18} aria-hidden /> WhatsApp
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function Confirm({
  label,
  question,
  yes,
  danger,
  busy,
  onYes,
  onCancel,
}: {
  label: string;
  question: ReactNode;
  yes: string;
  danger?: boolean;
  busy: boolean;
  onYes: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-label={label}
      className={`enter rounded-2xl border p-4 ${danger ? "border-danger/30 bg-danger-soft" : "border-info/30 bg-info-soft"}`}
    >
      <p className="mb-3 font-medium text-ink">{question}</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onYes}
          className={`btn btn-lg ${danger ? "btn-danger" : "btn-primary"}`}
        >
          {yes}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="btn btn-ghost btn-lg">
          Cancel
        </button>
      </div>
    </div>
  );
}

function DealView({ id }: { id: string }) {
  const router = useRouter();
  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<"delete" | "unsell" | null>(null);
  const [editingSale, setEditingSale] = useState(false);
  const [deleted, setDeleted] = useState(false);

  const load = useCallback(async () => {
    try {
      setDeal(await getDeal(id));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const saveSale = async (payload: DealPayload) => {
    setDeal(await updateDeal(id, payload));
    setEditingSale(false);
  };
  const onAddExpense = async (payload: ExpensePayload) => {
    await addExpense(id, payload);
    await load(); // totals and profit change with it
  };
  const done = useCallback(() => router.replace("/deals"), [router]);
  const sold = deal?.status === "sold";
  const v = deal?.vehicle;

  return (
    <>
      <AppHeader title="Deal" back={{ href: "/deals", label: "Back to deals" }} />
      <div className="page">
        {error && (
          <p role="alert" className="alert-error mb-4">
            {error}
          </p>
        )}
        {!deal && !error && (
          <div role="status" className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
            <span className="sr-only">Loading...</span>
            <div className="skeleton h-80" />
            <div className="skeleton h-64" />
          </div>
        )}

        {deal && !deleted && (
          <div className="enter grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-4 lg:col-start-2 lg:row-start-1">
              <div className="card space-y-2 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-2xl font-bold break-words text-ink">
                    {vehicleLabel(v!)}
                  </h2>
                  <DealStatusBadge status={deal.status} />
                </div>
                <p className="text-sm text-muted">
                  {[v!.kind, v!.regYear, v!.fuel].filter(Boolean).join(" · ")}
                </p>
                {v!.engineNo && <p className="text-sm break-all text-muted">Engine {v!.engineNo}</p>}
                {v!.chassisNo && (
                  <p className="text-sm break-all text-muted">Chassis {v!.chassisNo}</p>
                )}
                {deal.notes && (
                  <p className="text-sm break-words whitespace-pre-wrap text-ink">{deal.notes}</p>
                )}
              </div>
              <ProfitCard deal={deal} />
            </div>

            <div className="space-y-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
              <section aria-label="Bought" className="card space-y-3 p-4 sm:p-5">
                <h3 className="text-lg font-bold text-ink">Bought</h3>
                <p className="text-ink">
                  <b className="tabular-nums">
                    {deal.buyPrice === null ? "Price not added" : formatMoney(deal.buyPrice)}
                  </b>
                  {deal.buyDate && <span className="text-muted"> on {formatDay(deal.buyDate)}</span>}
                </p>
                <PartyLine title="Bought from" party={deal.seller} />
              </section>

              <section aria-label="Expenses" className="card space-y-4 p-4 sm:p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-lg font-bold text-ink">Expenses</h3>
                  <b className="tabular-nums">{formatMoney(deal.expensesTotal)}</b>
                </div>
                <ExpenseList
                  items={deal.expenses}
                  onDelete={(eid) =>
                    run(async () => {
                      await deleteExpense(id, eid);
                      await load();
                    })
                  }
                />
                <div className="border-t border-line pt-4">
                  <ExpenseForm onAdd={onAddExpense} />
                </div>
              </section>

              <section aria-label="Sold" className="card space-y-3 p-4 sm:p-5">
                <h3 className="text-lg font-bold text-ink">{sold ? "Sold" : "Sell it"}</h3>
                {sold && !editingSale ? (
                  <>
                    <p className="text-ink">
                      <b className="tabular-nums">
                        {deal.sellPrice === null ? "Price not added" : formatMoney(deal.sellPrice)}
                      </b>
                      {deal.sellDate && (
                        <span className="text-muted"> on {formatDay(deal.sellDate)}</span>
                      )}
                    </p>
                    <PartyLine title="Sold to" party={deal.buyer} />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingSale(true)}
                        className="btn btn-ghost btn-lg"
                      >
                        Edit sale
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirming("unsell")}
                        className="btn btn-ghost btn-lg"
                      >
                        Back to stock
                      </button>
                    </div>
                    {confirming === "unsell" && (
                      <Confirm
                        label="Confirm back to stock"
                        question="Move back to stock? The sale price and buyer are kept."
                        yes="Yes, move"
                        busy={busy}
                        onCancel={() => setConfirming(null)}
                        onYes={() =>
                          run(async () => {
                            setDeal(await updateDeal(id, { status: "in_stock" }));
                            setConfirming(null);
                          })
                        }
                      />
                    )}
                  </>
                ) : (
                  <SaleForm key={deal.updatedAt} deal={deal} onSubmit={saveSale} />
                )}
              </section>

              <PhotoGrid dealId={deal.id} />
            </div>

            <div className="space-y-3 lg:col-start-2 lg:row-start-2">
              <div className="grid grid-cols-2 gap-2">
                <Link href={`/deals/${deal.id}/edit`} className="btn btn-ghost btn-lg">
                  <Pencil size={18} aria-hidden /> Edit
                </Link>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming("delete")}
                  className="btn btn-danger-ghost btn-lg"
                >
                  <Trash2 size={18} aria-hidden /> Delete
                </button>
              </div>
              {confirming === "delete" && (
                <Confirm
                  label="Confirm delete"
                  question="Delete this deal? You can undo for a few seconds."
                  yes="Yes, delete"
                  danger
                  busy={busy}
                  onCancel={() => setConfirming(null)}
                  onYes={() =>
                    run(async () => {
                      await deleteDeal(id);
                      setConfirming(null);
                      setDeleted(true);
                    })
                  }
                />
              )}
            </div>
          </div>
        )}

        {deleted && (
          <>
            <p className="py-10 text-center text-muted">Deal deleted.</p>
            <UndoToast
              message="Deal deleted"
              onUndo={() =>
                run(async () => {
                  await restoreDeal(id);
                  setDeleted(false);
                  await load();
                })
              }
              onDone={done}
            />
          </>
        )}
      </div>
    </>
  );
}

export default function DealPage() {
  const { id } = useParams<{ id: string }>();
  return <DealView key={id} id={id} />;
}
