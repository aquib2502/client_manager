"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PolicyForm } from "../../../../components/PolicyForm";
import type { PickedClient } from "../../../../components/ClientPicker";
import { getClient } from "../../../../lib/clientsApi";
import { createPolicy } from "../../../../lib/policiesApi";

function NewPolicy() {
  const router = useRouter();
  const clientId = useSearchParams().get("clientId");
  // undefined = still looking up the preselected client; null = nothing preselected
  const [preset, setPreset] = useState<PickedClient | null | undefined>(
    clientId ? undefined : null,
  );

  useEffect(() => {
    if (!clientId) return;
    getClient(clientId)
      .then((c) => setPreset({ kind: "existing", id: c.id, name: c.name, mobile: c.mobile }))
      .catch(() => setPreset(null)); // fall back to the normal picker
  }, [clientId]);

  if (preset === undefined) {
    return (
      <p role="status" className="p-4 text-slate-500">
        Loading...
      </p>
    );
  }
  return (
    <PolicyForm
      initialClient={preset ?? undefined}
      onSubmit={async (payload) => {
        const created = await createPolicy(payload);
        router.replace(`/policies/${created.id}`);
      }}
    />
  );
}

export default function NewPolicyPage() {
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
        <h1 className="text-xl font-bold">New policy</h1>
      </header>
      <Suspense>
        <NewPolicy />
      </Suspense>
    </>
  );
}
