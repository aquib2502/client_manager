"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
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
      <header className="flex items-center gap-2 bg-navy px-2 py-2 text-white">
        <Link
          href={`/policies/${id}`}
          aria-label="Back to policy"
          className="grid size-11 place-items-center"
        >
          <ArrowLeft size={22} aria-hidden />
        </Link>
        <h1 className="text-xl font-bold">Edit policy</h1>
      </header>
      {error && (
        <p role="alert" className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {!policy && !error && (
        <p role="status" className="p-4 text-slate-500">
          Loading...
        </p>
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
