"use client";

import { ArrowLeft, MessageCircle, Pencil, Phone, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { telUrl, whatsappUrl } from "@cm/shared";
import { ClientPolicies } from "../../../../components/ClientPolicies";
import { UndoToast } from "../../../../components/UndoToast";
import { deleteClient, getClient, restoreClient, type ClientDto } from "../../../../lib/clientsApi";

const big =
  "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl text-base font-semibold";

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="break-words whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

export default function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [client, setClient] = useState<ClientDto | null>(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [deleted, setDeleted] = useState(false);

  const load = useCallback(() => {
    getClient(id)
      .then((c) => {
        setClient(c);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(load, [load]);

  async function onDelete() {
    try {
      await deleteClient(id);
      setConfirming(false);
      setDeleted(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onUndo() {
    try {
      await restoreClient(id);
      setDeleted(false);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const tel = client?.mobile ? telUrl(client.mobile) : null;
  const wa = client?.mobile ? whatsappUrl(client.mobile) : null;

  return (
    <>
      <header className="flex items-center gap-2 bg-navy px-2 py-2 text-white">
        <Link
          href="/clients"
          aria-label="Back to clients"
          className="grid size-11 place-items-center"
        >
          <ArrowLeft size={22} aria-hidden />
        </Link>
        <h1 className="text-xl font-bold">Client</h1>
      </header>

      {error && (
        <p role="alert" className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {!client && !error && (
        <p role="status" className="p-4 text-slate-500">
          Loading...
        </p>
      )}

      {client && !deleted && (
        <div className="space-y-4 p-4">
          <h2 className="text-2xl font-bold break-words">{client.name}</h2>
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
          <dl className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
            <Detail label="Mobile">{client.mobile ?? "Not added"}</Detail>
            {client.altMobile && <Detail label="Alt mobile">{client.altMobile}</Detail>}
            {client.email && <Detail label="Email">{client.email}</Detail>}
            {client.address && <Detail label="Address">{client.address}</Detail>}
            {client.notes && <Detail label="Notes">{client.notes}</Detail>}
          </dl>

          <ClientPolicies clientId={client.id} />

          <div className="flex gap-2">
            <Link
              href={`/clients/${client.id}/edit`}
              className={`${big} border border-slate-300 bg-white text-navy`}
            >
              <Pencil size={18} aria-hidden /> Edit
            </Link>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className={`${big} border border-rose-300 bg-white text-rose-600`}
            >
              <Trash2 size={18} aria-hidden /> Delete
            </button>
          </div>

          {confirming && (
            <div
              role="alertdialog"
              aria-label="Confirm delete"
              className="rounded-2xl bg-rose-50 p-4"
            >
              <p className="mb-3 font-medium">
                Delete {client.name}? You can undo for a few seconds.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onDelete}
                  className="min-h-12 flex-1 rounded-xl bg-rose-600 font-semibold text-white"
                >
                  Yes, delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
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
          <p className="p-4 text-slate-500">Client deleted.</p>
          <UndoToast
            message="Client deleted"
            onUndo={onUndo}
            onDone={() => router.replace("/clients")}
          />
        </>
      )}
    </>
  );
}
