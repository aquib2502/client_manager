"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { me } from "../lib/api";
import { Splash } from "./Splash";

/**
 * Checks the session once when the app opens. Moving between pages does not re-check (the
 * layout, and with it this gate and the sidebar, stays mounted); every API call is still
 * protected by the server, and a 401 there sends the user back to login.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const path = useRef(pathname);
  path.current = pathname;
  const [state, setState] = useState<"checking" | "in" | "out">("checking");

  useEffect(() => {
    let cancelled = false;
    me().then((ok) => {
      if (cancelled) return;
      if (ok) setState("in");
      else {
        setState("out");
        router.replace(`/login?next=${encodeURIComponent(path.current)}`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (state !== "in") return <Splash />;
  return <>{children}</>;
}
