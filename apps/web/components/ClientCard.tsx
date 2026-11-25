import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { telUrl, whatsappUrl } from "@cm/shared";
import type { ClientDto } from "../lib/clientsApi";

const action =
  "flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold";

export function ClientCard({ client }: { client: ClientDto }) {
  const tel = client.mobile ? telUrl(client.mobile) : null;
  const wa = client.mobile ? whatsappUrl(client.mobile) : null;
  return (
    <li className="rounded-2xl bg-white p-3 shadow-sm">
      <Link href={`/clients/${client.id}`} className="block min-h-11">
        <span className="block break-words text-base font-semibold text-slate-900">
          {client.name}
        </span>
        <span className="block text-sm text-slate-500">{client.mobile ?? "No phone"}</span>
      </Link>
      {(tel || wa) && (
        <div className="mt-2 flex gap-2">
          {tel && (
            <a href={tel} className={`${action} flex-1 bg-green-600 text-white`}>
              <Phone size={18} aria-hidden /> Call
            </a>
          )}
          {wa && (
            <a href={wa} className={`${action} flex-1 bg-teal text-white`}>
              <MessageCircle size={18} aria-hidden /> WhatsApp
            </a>
          )}
        </div>
      )}
    </li>
  );
}
