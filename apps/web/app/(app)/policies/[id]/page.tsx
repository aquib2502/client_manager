"use client";

import type { RenewalStatus } from "@cm/shared";
import { telUrl, whatsappUrl } from "@cm/shared";
import { CalendarClock, MessageCircle, Pencil, Phone, RefreshCw, Trash2 } from "../../../../components/icons";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AppHeader } from "../../../../components/AppHeader";
import { FollowUpForm } from "../../../../components/FollowUpForm";
import { FollowUpList } from "../../../../components/FollowUpList";
import { DUE_TONE } from "../../../../components/PolicyCard";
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

const STATUSES: RenewalStatus[] = ["follow_up", "promised", "renewed", "lost", "other"];

function Detail({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="break-words whitespace-pre-wrap text-ink">{children}</dd>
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
      <AppHeader title="Policy" back={{ href: "/policies", label: "Back to policies" }} />

      <div className="page">
        {error && (
          <p role="alert" className="alert-error mb-4">
            {error}
          </p>
        )}
        {!policy && !error && (
          <div role="status" className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
            <span className="sr-only">Loading...</span>
            <div className="skeleton h-80" />
            <div className="skeleton h-64" />
          </div>
        )}

        {policy && !deleted && (
          <div className="enter grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            {/* Summary: first on phones, right column on laptops */}
            <div className="card space-y-4 p-4 sm:p-5 lg:col-start-2 lg:row-start-1">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-2xl font-bold break-words text-ink">
                    {client!.deleted ? (
                      <>
                        {client!.name}{" "}
                        <span className="text-base font-normal text-subtle">(deleted client)</span>
                      </>
                    ) : (
                      <Link
                        href={`/clients/${client!.id}`}
                        className="decoration-line-strong underline-offset-4 hover:underline"
                      >
                        {client!.name}
                      </Link>
                    )}
                  </h2>
                  <StatusBadge status={policy.renewalStatus} />
                </div>
                <span
                  className={`mt-1.5 inline-flex items-center gap-1.5 text-sm font-bold ${closed ? DUE_TONE.none : DUE_TONE[due!.tone]}`}
                >
                  <CalendarClock size={15} aria-hidden />
                  {closed && policy.dueDate ? `Due ${formatDay(policy.dueDate)}` : due!.text}
                </span>
              </div>

              {(tel || wa) && (
                <div className="grid grid-cols-2 gap-2">
                  {tel && (
                    <a href={tel} className="btn btn-primary btn-lg">
                      <Phone size={19} aria-hidden /> Call
                    </a>
                  )}
                  {wa && (
                    <a href={wa} className="btn btn-whatsapp btn-lg">
                      <MessageCircle size={19} aria-hidden /> WhatsApp
                    </a>
                  )}
                </div>
              )}

              <section aria-label="Change status" className="border-t border-line pt-4">
                <span className="label">Status</span>
                <div className="flex flex-wrap gap-2">
                  {STATUSES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      aria-pressed={policy.renewalStatus === s}
                      onClick={() => policy.renewalStatus !== s && changeStatus(s)}
                      className="chip"
                    >
                      {STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
              </section>
            </div>

            {/* Activity: middle on phones, the wide left column on laptops */}
            <div className="space-y-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
              <FollowUpForm onSubmit={onFollowUp} />

              <section aria-label="Follow-up history">
                <h3 className="mb-3 text-lg font-bold text-ink">History</h3>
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
            </div>

            {/* Record details and actions */}
            <div className="space-y-4 lg:col-start-2 lg:row-start-2">
              <dl className="card grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:p-5">
                <Detail label="Vehicle" wide>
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
                {policy.policyNo && (
                  <Detail label="Policy no" wide>
                    <span className="font-mono">{policy.policyNo}</span>
                  </Detail>
                )}
                {policy.refName && <Detail label="Reference">{policy.refName}</Detail>}
                {policy.refMobile && <Detail label="Reference mobile">{policy.refMobile}</Detail>}
                {policy.intermediaryName && (
                  <Detail label="Intermediary" wide>
                    {policy.intermediaryName}
                  </Detail>
                )}
                {policy.startDate && <Detail label="Start">{formatDay(policy.startDate)}</Detail>}
                {policy.endDate && <Detail label="End">{formatDay(policy.endDate)}</Detail>}
                {policy.grossPremium !== null && (
                  <Detail label="Gross premium" wide>
                    <span className="font-mono text-lg font-bold">
                      {formatMoney(policy.grossPremium)}
                    </span>
                  </Detail>
                )}
                {policy.notes && (
                  <Detail label="Notes" wide>
                    {policy.notes}
                  </Detail>
                )}
                {policy.renewalOfId && (
                  <Detail label="Renewal of" wide>
                    <Link
                      href={`/policies/${policy.renewalOfId}`}
                      className="font-medium text-accent-ink underline underline-offset-4"
                    >
                      Previous policy
                    </Link>
                  </Detail>
                )}
              </dl>

              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming("renew")}
                className="btn btn-accent btn-lg w-full"
              >
                <RefreshCw size={18} aria-hidden /> Renew
              </button>

              <div className="grid grid-cols-2 gap-2">
                <Link href={`/policies/${policy.id}/edit`} className="btn btn-ghost btn-lg">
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

              {confirming === "renew" && (
                <div
                  role="alertdialog"
                  aria-label="Confirm renew"
                  className="enter rounded-2xl border border-info/30 bg-info-soft p-4"
                >
                  <p className="mb-3 font-medium text-ink">
                    Renew this policy? A new policy for next year is created and this one is marked
                    Renewed.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onRenew}
                      className="btn btn-primary btn-lg"
                    >
                      {busy ? "Renewing..." : "Yes, renew"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirming(null)}
                      className="btn btn-ghost btn-lg"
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
                  className="enter rounded-2xl border border-danger/30 bg-danger-soft p-4"
                >
                  <p className="mb-3 font-medium text-ink">
                    Delete this policy? You can undo for a few seconds.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onDelete}
                      className="btn btn-danger btn-lg"
                    >
                      Yes, delete
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirming(null)}
                      className="btn btn-ghost btn-lg"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {deleted && (
          <>
            <p className="py-10 text-center text-muted">Policy deleted.</p>
            <UndoToast
              message="Policy deleted"
              onUndo={onUndo}
              onDone={() => router.replace("/policies")}
            />
          </>
        )}
      </div>
    </>
  );
}

export default function PolicyPage() {
  const { id } = useParams<{ id: string }>();
  // key: opening another policy (e.g. after Renew) starts with fresh state
  return <PolicyView key={id} id={id} />;
}
