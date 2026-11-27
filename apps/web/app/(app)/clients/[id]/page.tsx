"use client";

import { Mail, MapPin, MessageCircle, NotebookText, Pencil, Phone, Smartphone, Trash2 } from "../../../../components/icons";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { telUrl, whatsappUrl } from "@cm/shared";
import { AppHeader } from "../../../../components/AppHeader";
import { ClientPolicies } from "../../../../components/ClientPolicies";
import { Initials } from "../../../../components/Initials";
import { UndoToast } from "../../../../components/UndoToast";
import { deleteClient, getClient, restoreClient, type ClientDto } from "../../../../lib/clientsApi";

function Detail({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 text-subtle">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-muted">{label}</dt>
        <dd className="break-words whitespace-pre-wrap text-ink">{children}</dd>
      </div>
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
      <AppHeader
        title="Client"
        back={{ href: "/clients", label: "Back to clients" }}
      />

      <div className="page">
        {error && (
          <p role="alert" className="alert-error mb-4">
            {error}
          </p>
        )}
        {!client && !error && (
          <div role="status" aria-label="Loading..." className="grid grid-cols-1 gap-4 lg:grid-cols-[380px_1fr]">
            <span className="sr-only">Loading...</span>
            <div className="skeleton h-72" />
            <div className="skeleton h-48" />
          </div>
        )}

        {client && !deleted && (
          <div className="enter grid grid-cols-1 items-start gap-6 lg:grid-cols-[380px_1fr]">
            <div className="space-y-4 lg:sticky lg:top-28">
              <div className="card p-4 sm:p-5">
                <div className="flex items-center gap-4">
                  <Initials name={client.name} size="lg" />
                  <h2 className="min-w-0 text-2xl font-bold break-words text-ink">
                    {client.name}
                  </h2>
                </div>
                {(tel || wa) && (
                  <div className="mt-4 grid grid-cols-2 gap-2">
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
                <dl className="mt-5 divide-y divide-line border-t border-line pt-4">
                  <Detail label="Mobile" icon={<Smartphone size={17} aria-hidden />}>
                    <span className="font-mono">{client.mobile ?? "Not added"}</span>
                  </Detail>
                  {client.altMobile && (
                    <Detail label="Alt mobile" icon={<Smartphone size={17} aria-hidden />}>
                      <span className="font-mono">{client.altMobile}</span>
                    </Detail>
                  )}
                  {client.email && (
                    <Detail label="Email" icon={<Mail size={17} aria-hidden />}>
                      {client.email}
                    </Detail>
                  )}
                  {client.address && (
                    <Detail label="Address" icon={<MapPin size={17} aria-hidden />}>
                      {client.address}
                    </Detail>
                  )}
                  {client.notes && (
                    <Detail label="Notes" icon={<NotebookText size={17} aria-hidden />}>
                      {client.notes}
                    </Detail>
                  )}
                </dl>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Link href={`/clients/${client.id}/edit`} className="btn btn-ghost btn-lg">
                  <Pencil size={18} aria-hidden /> Edit
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="btn btn-danger-ghost btn-lg"
                >
                  <Trash2 size={18} aria-hidden /> Delete
                </button>
              </div>

              {confirming && (
                <div
                  role="alertdialog"
                  aria-label="Confirm delete"
                  className="enter rounded-2xl border border-danger/30 bg-danger-soft p-4"
                >
                  <p className="mb-3 font-medium text-ink">
                    Delete {client.name}? You can undo for a few seconds.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={onDelete} className="btn btn-danger btn-lg">
                      Yes, delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(false)}
                      className="btn btn-ghost btn-lg"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <ClientPolicies clientId={client.id} />
          </div>
        )}

        {deleted && (
          <>
            <p className="py-10 text-center text-muted">Client deleted.</p>
            <UndoToast
              message="Client deleted"
              onUndo={onUndo}
              onDone={() => router.replace("/clients")}
            />
          </>
        )}
      </div>
    </>
  );
}
