import Link from "next/link";
import { telUrl, whatsappUrl } from "@cm/shared";
import type { ClientDto } from "../lib/clientsApi";
import { formatDay } from "../lib/dueLabel";
import { ChevronRight, MessageCircle, Phone } from "./icons";
import { Initials } from "./Initials";
import { rowAction } from "./Table";

/** One client as a table row; the whole row opens the client. */
export function ClientCard({ client }: { client: ClientDto }) {
  const tel = client.mobile ? telUrl(client.mobile) : null;
  const wa = client.mobile ? whatsappUrl(client.mobile) : null;
  const count = client.policyCount ?? 0;
  return (
    <div role="row" className="t-row group">
      <div role="cell" style={{ gridArea: "client" }} className="flex items-center gap-3">
        <Initials name={client.name} />
        <div className="min-w-0">
          <Link
            href={`/clients/${client.id}`}
            className="row-link block break-words font-bold text-ink group-hover:text-primary"
          >
            {client.name}
          </Link>
          <span className="block text-sm text-muted tabular-nums">{client.mobile ?? "No phone"}</span>
        </div>
      </div>
      <div role="cell" style={{ gridArea: "email" }} className="hidden truncate text-sm text-muted @3xl:block">
        {client.email ?? <span className="text-subtle">-</span>}
      </div>
      <div role="cell" style={{ gridArea: "policies" }} className="hidden @3xl:block">
        {client.policyCount !== undefined && (
          <span
            className={`inline-flex min-w-8 justify-center rounded-full px-2.5 py-1 text-xs leading-none font-black tabular-nums ${count > 0 ? "bg-accent-soft text-accent-ink" : "bg-surface-2 text-subtle"}`}
          >
            {count}
          </span>
        )}
      </div>
      <div role="cell" style={{ gridArea: "added" }} className="hidden text-sm text-muted tabular-nums @3xl:block">
        {formatDay(client.createdAt.slice(0, 10))}
      </div>
      <div role="cell" style={{ gridArea: "actions" }} className="flex items-center justify-end gap-1.5">
        {tel && (
          <a href={tel} aria-label="Call" title="Call" className={`${rowAction} bg-primary text-on-primary`}>
            <Phone size={18} aria-hidden />
          </a>
        )}
        {wa && (
          <a href={wa} aria-label="WhatsApp" title="WhatsApp" className={`${rowAction} bg-whatsapp text-white`}>
            <MessageCircle size={19} aria-hidden />
          </a>
        )}
        <ChevronRight
          size={16}
          aria-hidden
          className="ml-1 hidden text-subtle transition-transform group-hover:translate-x-0.5 @3xl:block"
        />
      </div>
    </div>
  );
}
