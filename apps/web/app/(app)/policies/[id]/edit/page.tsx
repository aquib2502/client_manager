"use client";

import { AppHeader } from "../../../../../components/AppHeader";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PolicyForm } from "../../../../../components/PolicyForm";
import { getPolicy, updatePolicy, type PolicyDto } from "../../../../../lib/policiesApi";

export default function EditPolicyPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [policy, setPolicy] = useState<PolicyDto | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getPolicy(id)
      .then(setPolicy)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  return (
    <>
      <AppHeader title="Edit policy" back={{ href: `/policies/${id}`, label: "Back to policy" }} />
      {error && (
        <div className="page">
          <p role="alert" className="alert-error">
            {error}
          </p>
        </div>
      )}
      {!policy && !error && (
        <div role="status" className="page">
          <span className="sr-only">Loading...</span>
          <div className="skeleton mx-auto h-96 max-w-3xl" />
        </div>
      )}
      {policy && (
        <PolicyForm
          initial={policy}
          onSubmit={async (payload) => {
            await updatePolicy(policy.id, payload);
            router.replace(`/policies/${policy.id}`);
          }}
        />
      )}
    </>
  );
}
