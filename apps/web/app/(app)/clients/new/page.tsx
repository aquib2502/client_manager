"use client";

import { AppHeader } from "../../../../components/AppHeader";
import { useRouter } from "next/navigation";
import { ClientForm } from "../../../../components/ClientForm";
import { createClient } from "../../../../lib/clientsApi";

export default function NewClientPage() {
  const router = useRouter();
  return (
    <>
      <AppHeader title="New client" back={{ href: "/clients", label: "Back to clients" }} />
      <ClientForm
        onSubmit={async (values) => {
          const created = await createClient(values);
          router.replace(`/clients/${created.id}`);
        }}
      />
    </>
  );
}
