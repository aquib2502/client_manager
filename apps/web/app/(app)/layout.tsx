import type { ReactNode } from "react";
import { AuthGate } from "../../components/AuthGate";
import { BottomTabs } from "../../components/BottomTabs";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      {/* Phone: room for the floating dock. Laptop: room for the sidebar. */}
      <div className="app-main min-h-dvh pb-[calc(env(safe-area-inset-bottom)+7rem)] lg:pb-12">
        {children}
      </div>
      <BottomTabs />
    </AuthGate>
  );
}
