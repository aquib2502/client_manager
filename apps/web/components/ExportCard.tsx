import { Download, FileDown } from "./icons";

/** A plain link: the browser downloads the file and sends the login cookie by itself. */
export function ExportCard() {
  return (
    <section aria-label="Export to Excel" className="card flex flex-col gap-3 p-4 sm:p-5">
      <span className="grid size-11 place-items-center rounded-xl bg-ok-soft text-ok">
        <FileDown size={22} aria-hidden />
      </span>
      <div>
        <h2 className="text-base font-bold text-ink">Export to Excel</h2>
        <p className="text-sm text-muted">
          Download every policy in the same layout as your original sheet. Good as a backup too.
        </p>
      </div>
      <a href="/api/export/policies.xlsx" download className="btn btn-ghost btn-lg mt-auto w-full">
        <Download size={18} aria-hidden /> Download Excel
      </a>
      <a href="/api/export/deals.xlsx" download className="btn btn-ghost btn-lg w-full">
        <Download size={18} aria-hidden /> Download deals
      </a>
    </section>
  );
}
