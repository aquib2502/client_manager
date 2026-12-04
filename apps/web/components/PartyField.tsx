"use client";

import { clientInputSchema } from "@cm/shared";
import { ApiError, createClient } from "../lib/clientsApi";
import type { Party } from "../lib/dealsApi";
import { ClientPicker, type PickedClient } from "./ClientPicker";

/** A seller or buyer: a client, or name and mobile saved on the deal only ("walk-in"). */
export type PartyValue = PickedClient | { kind: "walkin"; name: string; mobile: string } | null;

export function partyValue(p: Party | null | undefined): PartyValue {
  if (!p) return null;
  if (p.clientId) return { kind: "existing", id: p.clientId, name: p.name ?? "", mobile: p.mobile };
  return { kind: "walkin", name: p.name ?? "", mobile: p.mobile ?? "" };
}

/** Message when a new client's details would be refused, so nothing is sent. */
export function partyError(value: PartyValue): string | undefined {
  if (value?.kind !== "new") return undefined;
  const check = clientInputSchema.safeParse({ name: value.name, mobile: value.mobile });
  return check.success ? undefined : (check.error.issues[0]?.message ?? "Check the client details");
}

/**
 * The fields to send for one side. A new client is created first and handed back through
 * `keep`, so that saving again reuses it. Nothing is sent when the side was not changed.
 */
export async function partyFields(
  side: "seller" | "buyer",
  value: PartyValue,
  initial: PartyValue,
  keep: (v: PartyValue) => void,
): Promise<Record<string, string>> {
  if (value === initial) return {};
  if (!value) {
    return initial
      ? { [`${side}ClientId`]: "", [`${side}Name`]: "", [`${side}Mobile`]: "" }
      : {};
  }
  if (value.kind === "walkin") return {};
  if (value.kind === "existing") return { [`${side}ClientId`]: value.id };
  let created;
  try {
    created = await createClient({
      name: value.name,
      ...(value.mobile ? { mobile: value.mobile } : {}),
    });
  } catch (err) {
    const detail = err instanceof ApiError && err.fields ? Object.values(err.fields)[0] : undefined;
    throw new ApiError(400, "validation_error", "Could not create the client", {
      [`${side}ClientId`]:
        detail ?? (err instanceof Error ? err.message : "Could not create the client"),
    });
  }
  keep({ kind: "existing", id: created.id, name: value.name, mobile: value.mobile || null });
  return { [`${side}ClientId`]: created.id };
}

export function PartyField({
  label,
  side,
  value,
  onChange,
  error,
}: {
  label: string;
  side: "seller" | "buyer";
  value: PartyValue;
  onChange: (v: PartyValue) => void;
  error?: string;
}) {
  if (value?.kind === "walkin") {
    return (
      <div>
        <span className="label">{label}</span>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-2 pl-3">
          <span className="min-w-0 break-words">
            <span className="block font-bold text-ink">{value.name || "No name"}</span>
            {value.mobile && (
              <span className="block font-mono text-sm text-muted">{value.mobile}</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={`Remove ${side}`}
            className="btn btn-ghost min-h-11 shrink-0 px-3 text-sm"
          >
            Remove
          </button>
        </div>
        {error && <p className="field-error">{error}</p>}
      </div>
    );
  }
  return <ClientPicker label={label} value={value} onChange={onChange} error={error} />;
}
