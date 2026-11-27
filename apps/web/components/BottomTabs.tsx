"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { memo, useEffect, useState } from "react";
import { TABS, activeTab } from "../lib/tabs";
import { BrandMark } from "./BrandMark";
import { LogoutButton } from "./LogoutButton";
import { CalendarCheck, Car, FileText, MoreHorizontal, PanelToggle, Users, type AppIcon } from "./icons";

const ICONS: Record<string, AppIcon> = {
  "/today": CalendarCheck,
  "/clients": Users,
  "/policies": FileText,
  "/deals": Car,
  "/more": MoreHorizontal,
};

const NAV_KEY = "cm-nav";

/** Collapse state lives on <html data-nav>, set before paint by the root layout's script. */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    setCollapsed(document.documentElement.dataset.nav === "collapsed");
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    if (next) document.documentElement.dataset.nav = "collapsed";
    else delete document.documentElement.dataset.nav;
    try {
      localStorage.setItem(NAV_KEY, next ? "collapsed" : "open");
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  };
  return { collapsed, toggle };
}

const NavLink = memo(function NavLink({
  href,
  label,
  active,
}: {
  href: string;
  label: string;
  active: boolean;
}) {
  const Icon = ICONS[href]!;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`nav-link group relative flex min-h-11 flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold transition-colors lg:flex-row lg:justify-start lg:gap-4 lg:rounded-xl lg:px-3 lg:py-3 lg:text-[17px] lg:font-normal ${
        active
          ? "text-accent lg:bg-white/[0.07]"
          : "text-chrome-ink/80 hover:text-white lg:hover:bg-white/[0.05]"
      }`}
    >
      <span
        className={`nav-icon grid h-8 w-12 shrink-0 place-items-center rounded-full lg:h-7 lg:w-7 lg:rounded-none ${
          active ? "bg-accent/15 lg:bg-transparent" : ""
        }`}
      >
        <Icon size={24} aria-hidden />
      </span>
      <span className="nav-label">{label}</span>
      {active && (
        <span
          aria-hidden
          className="absolute top-2.5 bottom-2.5 -left-4 hidden w-1 rounded-r-full bg-accent lg:block"
        />
      )}
    </Link>
  );
});

/**
 * The main navigation, rendered once by the app layout so it stays mounted between pages.
 * Phones: a floating dock at the bottom. Laptops: a sidebar that can collapse to icons.
 */
export function BottomTabs() {
  const current = activeTab(usePathname());
  const { collapsed, toggle } = useCollapsed();
  return (
    <nav
      aria-label="Main"
      className="app-nav fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 rounded-2xl bg-chrome/95 text-chrome-ink shadow-[var(--shadow-float)] backdrop-blur-xl lg:inset-x-auto lg:top-0 lg:bottom-0 lg:left-0 lg:flex lg:flex-col lg:rounded-none lg:bg-chrome lg:px-4 lg:py-6 lg:shadow-none"
    >
      <div className="nav-logo mb-5 hidden px-3 lg:flex">
        <BrandMark width={104} priority />
      </div>

      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="nav-toggle absolute top-8 -right-3.5 hidden size-7 place-items-center rounded-full border border-white/15 bg-chrome-2 text-chrome-ink shadow-md transition-transform hover:scale-110 hover:text-white lg:grid"
      >
        <PanelToggle size={15} aria-hidden />
      </button>

      <ul className="flex lg:flex-col lg:gap-1.5">
        {TABS.map((tab) => (
          <li key={tab.href} className="flex-1 lg:flex-none">
            <NavLink href={tab.href} label={tab.label} active={current?.href === tab.href} />
          </li>
        ))}
      </ul>

      <div className="mt-auto hidden border-t border-white/10 pt-4 lg:block">
        <LogoutButton variant="sidebar" />
      </div>
    </nav>
  );
}
