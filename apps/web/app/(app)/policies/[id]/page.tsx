"use client";

import type { RenewalStatus } from "@cm/shared";
import { telUrl, whatsappUrl } from "@cm/shared";
import { ArrowLeft, MessageCircle, Pencil, Phone, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { FollowUpForm } from "../../../../components/FollowUpForm";
import { FollowUpList } from "../../../../components/FollowUpList";
import { STATUS_LABELS, StatusBadge } from "../../../../components/StatusBadge";
import { UndoToast } from "../../../../components/UndoToast";
import { dueLabel, formatDay } from "../../../../lib/dueLabel";
import { formatMoney } from "../../../../lib/format";
import { vehicleLabel } from "../../../../lib/vehicle";
import {
  addFollowUp,
  deleteFollowUp,
  deletePolicy,
  getPolicy,
  listFollowUps,
  renewPolicy,
  restorePolicy,
  updatePolicy,
  type FollowUpDto,
  type PolicyDto,
} from "../../../../lib/policiesApi";
import { todayIso } from "@cm/shared";

const big =
  "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl text-base font-semibold";
const STATUSES: RenewalStatus[] = ["follow_up", "promised", "renewed", "lost", "other"];
const TONE = {
  overdue: "text-rose-600",
  soon: "text-amber-700",
  later: "text-slate-600",
  none: "text-slate-400",
} as const;

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="break-words whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

function PolicyView({ id }: { id: string }) {
  const router = useRouter();
  const [policy, setPolicy] = useState<PolicyDto | null>(null);
  const [followUps, setFollowUps] = useState<FollowUpDto[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<"renew" | "delete" | null>(null);
  const [deleted, setDeleted] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, f] = await Promise.all([getPolicy(id), listFollowUps(id)]);
      setPolicy(p);
      setFollowUps(f);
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

  const changeStatus = (status: RenewalStatus) =>
    run(async () => setPolicy(await updatePolicy(id, { renewalStatus: status })));

  const onRenew = () =>
    run(async () => {
      const next = await renewPolicy(id);
      setConfirming(null);
      router.push(`/policies/${next.id}`);
    });

  const onDelete = () =>
    run(async () => {
      await deletePolicy(id);
      setConfirming(null);
      setDeleted(true);
    });

  const onUndo = () =>
    run(async () => {
      await restorePolicy(id);
      setDeleted(false);
      await load();
    });

  const onFollowUp = async (payload: Parameters<typeof addFollowUp>[1]) => {
    await addFollowUp(id, payload);
    await load(); // the follow-up can change the policy status
  };

  const client = policy?.client;
  const reachable = client && client.mobile && !client.deleted;
  const tel = reachable ? telUrl(client.mobile!) : null;
  const wa = reachable ? whatsappUrl(client.mobile!) : null;
  const due = policy ? dueLabel(policy.dueDate, todayIso()) : null;
  const closed = policy?.renewalStatus === "renewed" || policy?.renewalStatus === "lost";

  return (
    <>
      <header className="flex items-center gap-2 bg-navy px-2 py-2 text-white">
        <Link
          href="/policies"
          aria-label="Back to policies"
          className="grid size-11 place-items-center"
        >
          <ArrowLeft size={22} aria-hidden />
        </Link>
        <h1 className="text-xl font-bold">Policy</h1>
      </header>

      {error && (
        <p role="alert" className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {!policy && !error && (
        <p role="status" className="p-4 text-slate-500">
          Loading...
        </p>
      )}

      {policy && !deleted && (
        <div className="space-y-4 p-4">
          <div>
            <h2 className="text-2xl font-bold break-words">
              {client!.deleted ? (
                <>
                  {client!.name}{" "}
                  <span className="text-base font-normal text-slate-500">(deleted client)</span>
                </>
              ) : (
                <Link href={`/clients/${client!.id}`} className="underline decoration-slate-300">
                  {client!.name}
                </Link>
              )}
            </h2>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className={`text-sm font-semibold ${closed ? TONE.none : TONE[due!.tone]}`}>
                {closed && policy.dueDate ? `Due ${formatDay(policy.dueDate)}` : due!.text}
              </span>
              <StatusBadge status={policy.renewalStatus} />
            </div>
          </div>

          {(tel || wa) && (
            <div className="flex gap-2">
              {tel && (
                <a href={tel} className={`${big} bg-green-600 text-white`}>
                  <Phone size={20} aria-hidden /> Call
                </a>
              )}
              {wa && (
                <a href={wa} className={`${big} bg-teal text-white`}>
                  <MessageCircle size={20} aria-hidden /> WhatsApp
                </a>
              )}
            </div>
          )}

          <section aria-label="Change status">
            <span className="mb-1 block text-sm font-medium">Status</span>
            <div className="flex flex-wrap gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy}
                  aria-pressed={policy.renewalStatus === s}
                  onClick={() => policy.renewalStatus !== s && changeStatus(s)}
                  className={`min-h-11 rounded-full px-4 text-sm font-semibold disabled:opacity-60 ${
                    policy.renewalStatus === s
                      ? "bg-navy text-white"
                      : "bg-white text-slate-700 ring-1 ring-slate-300"
                  }`}
                >
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </section>

          <FollowUpForm onSubmit={onFollowUp} />

          <section aria-label="Follow-up history">
            <h3 className="mb-2 font-semibold">History</h3>
            <FollowUpList
              items={followUps}
              onDelete={(fid) =>
                run(async () => {
                  await deleteFollowUp(id, fid);
                  setFollowUps(await listFollowUps(id));
                })
              }
            />
          </section>

          <dl className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
            <Detail label="Vehicle">
              {policy.vehicle && vehicleLabel(policy.vehicle) !== "No vehicle"
                ? vehicleLabel(policy.vehicle)
                : "Not added"}
            </Detail>
            {policy.insurer && <Detail label="Insurer">{policy.insurer}</Detail>}
            {(policy.product || policy.subProduct) && (
              <Detail label="Product">
                {[policy.product, policy.subProduct].filter(Boolean).join(" · ")}
              </Detail>
            )}
            {policy.policyNo && <Detail label="Policy no">{policy.policyNo}</Detail>}
            {policy.startDate && <Detail label="Start">{formatDay(policy.startDate)}</Detail>}
            {policy.endDate && <Detail label="End">{formatDay(policy.endDate)}</Detail>}
            {policy.grossPremium !== null && (
              <Detail label="Gross premium">{formatMoney(policy.grossPremium)}</Detail>
            )}
            {policy.notes && <Detail label="Notes">{policy.notes}</Detail>}
            {policy.renewalOfId && (
              <Detail label="Renewal of">
                <Link href={`/policies/${policy.renewalOfId}`} className="underline">
                  Previous policy
                </Link>
              </Detail>
            )}
          </dl>

          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming("renew")}
            className={`${big} w-full bg-navy text-white disabled:opacity-60`}
          >
            <RefreshCw size={18} aria-hidden /> Renew
          </button>

          <div className="flex gap-2">
            <Link
              href={`/policies/${policy.id}/edit`}
              className={`${big} border border-slate-300 bg-white text-navy`}
            >
              <Pencil size={18} aria-hidden /> Edit
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming("delete")}
              className={`${big} border border-rose-300 bg-white text-rose-600 disabled:opacity-60`}
            >
              <Trash2 size={18} aria-hidden /> Delete
            </button>
          </div>

          {confirming === "renew" && (
            <div
              role="alertdialog"
              aria-label="Confirm renew"
              className="rounded-2xl bg-blue-50 p-4"
            >
              <p className="mb-3 font-medium">
                Renew this policy? A new policy for next year is created and this one is marked
                Renewed.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRenew}
                  className="min-h-12 flex-1 rounded-xl bg-navy font-semibold text-white disabled:opacity-60"
                >
                  {busy ? "Renewing..." : "Yes, renew"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming(null)}
                  className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {confirming === "delete" && (
            <div
              role="alertdialog"
              aria-label="Confirm delete"
              className="rounded-2xl bg-rose-50 p-4"
            >
              <p className="mb-3 font-medium">
                Delete this policy? You can undo for a few seconds.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onDelete}
                  className="min-h-12 flex-1 rounded-xl bg-rose-600 font-semibold text-white disabled:opacity-60"
                >
                  Yes, delete
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming(null)}
                  className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {deleted && (
        <>
          <p className="p-4 text-slate-500">Policy deleted.</p>
          <UndoToast
            message="Policy deleted"
            onUndo={onUndo}
            onDone={() => router.replace("/policies")}
          />
        </>
      )}
    </>
  );
}

export default function PolicyPage() {
  const { id } = useParams<{ id: string }>();
  // key: opening another policy (e.g. after Renew) starts with fresh state
  return <PolicyView key={id} id={id} />;
}
