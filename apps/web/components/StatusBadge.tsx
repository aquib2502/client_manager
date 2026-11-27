import type { RenewalStatus } from "@cm/shared";

const STYLES: Record<RenewalStatus, { label: string; className: string }> = {
  follow_up: { label: "Follow up", className: "bg-warn-soft text-warn" },
  promised: { label: "Promised", className: "bg-info-soft text-info" },
  renewed: { label: "Renewed", className: "bg-ok-soft text-ok" },
  lost: { label: "Lost", className: "bg-surface-2 text-muted ring-1 ring-line ring-inset" },
  other: { label: "Other", className: "bg-surface-2 text-muted ring-1 ring-line ring-inset" },
};

export const STATUS_LABELS = Object.fromEntries(
  Object.entries(STYLES).map(([k, v]) => [k, v.label]),
) as Record<RenewalStatus, string>;

export function StatusBadge({ status }: { status: RenewalStatus }) {
  const s = STYLES[status] ?? STYLES.other;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs leading-none font-bold ${s.className}`}
    >
      {s.label}
    </span>
  );
}
