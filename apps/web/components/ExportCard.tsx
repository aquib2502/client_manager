import { Download } from "lucide-react";

/** A plain link: the browser downloads the file and sends the login cookie by itself. */
export function ExportCard() {
  return (
    <section aria-label="Export to Excel" className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Export to Excel</h2>
      <p className="text-sm text-slate-600">
        Download every policy in the same layout as your original sheet. Good as a backup too.
      </p>
      <a
        href="/api/export/policies.xlsx"
        download
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-navy text-base font-semibold text-navy"
      >
        <Download size={18} aria-hidden /> Download Excel
      </a>
    </section>
  );
}
