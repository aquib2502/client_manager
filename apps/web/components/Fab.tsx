import { Plus } from "lucide-react";
import Link from "next/link";

/** Floating add button, sitting just above the bottom tab bar. */
export function Fab({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="fixed right-4 bottom-20 z-20 grid size-14 place-items-center rounded-full bg-teal text-white shadow-lg"
    >
      <Plus size={28} aria-hidden />
    </Link>
  );
}
