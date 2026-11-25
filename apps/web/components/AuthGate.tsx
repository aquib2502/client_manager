"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { me } from "../lib/api";

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<"checking" | "in" | "out">("checking");

  useEffect(() => {
    let cancelled = false;
    me().then((ok) => {
      if (cancelled) return;
      if (ok) setState("in");
      else {
        setState("out");
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router, pathname]);

  if (state !== "in") {
    return (
      <div role="status" className="grid min-h-screen place-items-center text-slate-500">
        Loading...
      </div>
    );
  }
  return <>{children}</>;
}
