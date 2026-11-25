import type { RenewalStatus } from "@cm/shared";

const STYLES: Record<RenewalStatus, { label: string; className: string }> = {
  follow_up: { label: "Follow up", className: "bg-amber-100 text-amber-800" },
  promised: { label: "Promised", className: "bg-blue-100 text-blue-800" },
  renewed: { label: "Renewed", className: "bg-green-100 text-green-800" },
  lost: { label: "Lost", className: "bg-slate-200 text-slate-700" },
  other: { label: "Other", className: "bg-slate-100 text-slate-600" },
};

export const STATUS_LABELS = Object.fromEntries(
  Object.entries(STYLES).map(([k, v]) => [k, v.label]),
) as Record<RenewalStatus, string>;

export function StatusBadge({ status }: { status: RenewalStatus }) {
  const s = STYLES[status] ?? STYLES.other;
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}
    >
      {s.label}
    </span>
  );
}
