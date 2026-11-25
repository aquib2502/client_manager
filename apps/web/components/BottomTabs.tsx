"use client";

import { CalendarCheck, Car, FileText, MoreHorizontal, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TABS, activeTab } from "../lib/tabs";

const ICONS: Record<string, LucideIcon> = {
  "/today": CalendarCheck,
  "/clients": Users,
  "/policies": FileText,
  "/deals": Car,
  "/more": MoreHorizontal,
};

export function BottomTabs() {
  const current = activeTab(usePathname());
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-xl">
        {TABS.map((tab) => {
          const Icon = ICONS[tab.href]!;
          const active = current?.href === tab.href;
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium ${
                  active ? "text-teal" : "text-slate-500"
                }`}
              >
                <Icon size={22} aria-hidden />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
