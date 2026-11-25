"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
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
      <header className="flex items-center gap-2 bg-navy px-2 py-2 text-white">
        <Link
          href={`/clients/${id}`}
          aria-label="Back to client"
          className="grid size-11 place-items-center"
        >
          <ArrowLeft size={22} aria-hidden />
        </Link>
        <h1 className="text-xl font-bold">Edit client</h1>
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
