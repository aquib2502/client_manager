"use client";

import { useRouter } from "next/navigation";
import { logout } from "../lib/api";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await logout();
        router.replace("/login");
      }}
      className="h-12 w-full rounded-xl border border-rose-300 bg-white text-base font-semibold text-rose-600"
    >
      Log out
    </button>
  );
}
