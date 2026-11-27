export const TABS = [
  { href: "/today", label: "Dashboard" },
  { href: "/clients", label: "Clients" },
  { href: "/policies", label: "Policies" },
  { href: "/deals", label: "Deals" },
  { href: "/more", label: "More" },
] as const;

export type Tab = (typeof TABS)[number];

export function activeTab(pathname: string): Tab | undefined {
  return TABS.find((t) => pathname === t.href || pathname.startsWith(`${t.href}/`));
}
