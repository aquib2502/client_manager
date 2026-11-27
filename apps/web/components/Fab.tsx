import { Plus } from "./icons";
import Link from "next/link";

/** Floating add button above the dock on phones. Laptops use the header button instead. */
export function Fab({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+6.25rem)] z-30 grid size-14 place-items-center rounded-2xl bg-accent text-ink shadow-[0_10px_30px_-8px_rgb(255_149_0/0.7)] transition-transform active:scale-95 lg:hidden"
    >
      <Plus size={28} aria-hidden />
    </Link>
  );
}

/** Same action as the Fab, shown in the header on laptops. */
export function HeaderAdd({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="btn btn-accent hidden lg:inline-flex">
      <Plus size={18} aria-hidden /> {label}
    </Link>
  );
}
