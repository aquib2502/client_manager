"use client";

import { AppHeader } from "../../../../components/AppHeader";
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
      <div role="status" className="page">
        <span className="sr-only">Loading...</span>
        <div className="skeleton mx-auto h-96 max-w-3xl" />
      </div>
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
      <AppHeader title="New policy" back={{ href: "/policies", label: "Back to policies" }} />
      <Suspense>
        <NewPolicy />
      </Suspense>
    </>
  );
}
