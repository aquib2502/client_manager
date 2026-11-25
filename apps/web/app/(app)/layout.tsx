import type { ReactNode } from "react";
import { AuthGate } from "../../components/AuthGate";
import { BottomTabs } from "../../components/BottomTabs";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <div className="mx-auto min-h-screen max-w-xl pb-24">{children}</div>
      <BottomTabs />
    </AuthGate>
  );
}
