"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppHeader } from "../../../../../components/AppHeader";
import { DealForm } from "../../../../../components/DealForm";
import { getDeal, updateDeal, type DealDetail } from "../../../../../lib/dealsApi";

export default function EditDealPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getDeal(id)
      .then(setDeal)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  return (
    <>
      <AppHeader title="Edit deal" back={{ href: `/deals/${id}`, label: "Back to deal" }} />
      {error && (
        <div className="page">
          <p role="alert" className="alert-error">
            {error}
          </p>
        </div>
      )}
      {!deal && !error && (
        <div role="status" className="page">
          <span className="sr-only">Loading...</span>
          <div className="skeleton mx-auto h-96 max-w-3xl" />
        </div>
      )}
      {deal && (
        <DealForm
          initial={deal}
          onSubmit={async (payload) => {
            await updateDeal(deal.id, payload);
            router.replace(`/deals/${deal.id}`);
          }}
        />
      )}
    </>
  );
}
