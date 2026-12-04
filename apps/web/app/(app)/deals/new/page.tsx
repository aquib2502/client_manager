"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "../../../../components/AppHeader";
import { DealForm } from "../../../../components/DealForm";
import { createDeal } from "../../../../lib/dealsApi";

export default function NewDealPage() {
  const router = useRouter();
  return (
    <>
      <AppHeader title="New deal" back={{ href: "/deals", label: "Back to deals" }} />
      <DealForm
        onSubmit={async (payload) => {
          const created = await createDeal(payload);
          router.replace(`/deals/${created.id}`);
        }}
      />
    </>
  );
}
