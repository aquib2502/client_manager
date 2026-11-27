"use client";

import { AppHeader } from "../../../../../components/AppHeader";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ClientForm } from "../../../../../components/ClientForm";
import { getClient, updateClient, type ClientDto } from "../../../../../lib/clientsApi";

export default function EditClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [client, setClient] = useState<ClientDto | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getClient(id)
      .then(setClient)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  return (
    <>
      <AppHeader title="Edit client" back={{ href: `/clients/${id}`, label: "Back to client" }} />
      {error && (
        <div className="page">
          <p role="alert" className="alert-error">
            {error}
          </p>
        </div>
      )}
      {!client && !error && (
        <div role="status" className="page">
          <span className="sr-only">Loading...</span>
          <div className="skeleton mx-auto h-96 max-w-3xl" />
        </div>
      )}
      {client && (
        <ClientForm
          selfId={client.id}
          initial={{
            name: client.name,
            mobile: client.mobile ?? "",
            altMobile: client.altMobile ?? "",
            email: client.email ?? "",
            address: client.address ?? "",
            notes: client.notes ?? "",
          }}
          onSubmit={async (values) => {
            await updateClient(client.id, values);
            router.replace(`/clients/${client.id}`);
          }}
        />
      )}
    </>
  );
}
