"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { logout } from "../lib/api";
import { LogOut } from "./icons";

/**
 * Ends the session on the server (clears the login cookie), then goes to the login page.
 * `full`: wide button (More page). `sidebar`: nav row. `icon`: compact header button (phones).
 */
export function LogoutButton({ variant = "full" }: { variant?: "full" | "sidebar" | "icon" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (busy) return;
    setBusy(true);
    await logout();
    router.replace("/login");
  }

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-label="Log out"
        className="btn-icon text-danger hover:bg-danger-soft"
      >
        <LogOut size={22} aria-hidden />
      </button>
    );
  }
  if (variant === "sidebar") {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="nav-link group relative flex min-h-11 w-full items-center gap-4 rounded-xl px-3 py-3 text-[17px] text-chrome-ink/80 transition-colors hover:bg-[#ff1f5a]/10 hover:text-[#ff7a9a] disabled:opacity-60"
      >
        <span className="nav-icon grid h-7 w-7 shrink-0 place-items-center">
          <LogOut size={24} aria-hidden />
        </span>
        <span className="nav-label">{busy ? "Logging out..." : "Log out"}</span>
      </button>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={busy} className="btn btn-danger-ghost btn-lg w-full">
      <LogOut size={20} aria-hidden /> {busy ? "Logging out..." : "Log out"}
    </button>
  );
}
