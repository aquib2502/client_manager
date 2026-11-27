import { ArrowLeft } from "./icons";
import Link from "next/link";
import { LogoutButton } from "./LogoutButton";
import type { ReactNode } from "react";

/**
 * Sticky page header shared by every screen: optional back link, title, subtitle,
 * actions on the right, and an optional row below (search, filters).
 */
export function AppHeader({
  title,
  subtitle,
  back,
  actions,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-line-strong/40 bg-band/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto w-full max-w-6xl px-4 lg:px-8">
        <div className="flex min-h-16 items-center gap-2 lg:min-h-20">
          {back && (
            <Link href={back.href} aria-label={back.label} className="btn-icon -ml-2.5">
              <ArrowLeft size={22} aria-hidden />
            </Link>
          )}
          <div className="min-w-0 flex-1 py-2">
            <h1 className="truncate text-[22px] font-bold text-ink lg:text-[28px]">
              {title}
            </h1>
            {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          {/* Phones have no sidebar, so logout lives in the header there */}
          <div className="-mr-2 shrink-0 lg:hidden">
            <LogoutButton variant="icon" />
          </div>
        </div>
        {children && <div className="pb-3">{children}</div>}
      </div>
    </header>
  );
}
