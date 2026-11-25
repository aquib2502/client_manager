"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClientForm } from "../../../../components/ClientForm";
import { createClient } from "../../../../lib/clientsApi";

export default function NewClientPage() {
  const router = useRouter();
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
        <h1 className="text-xl font-bold">New client</h1>
      </header>
      <ClientForm
        onSubmit={async (values) => {
          const created = await createClient(values);
          router.replace(`/clients/${created.id}`);
        }}
      />
    </>
  );
}
