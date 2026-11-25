"use client";

import { useRef, useState } from "react";
import { commitImport, previewImport, type ImportReport } from "../lib/importApi";

type Stage = "idle" | "checking" | "checked" | "importing" | "done";
const SHOW = 20;

function RowList({
  title,
  rows,
}: {
  title: string;
  rows: { rowNumber: number; message: string }[];
}) {
  if (rows.length === 0) return null;
  return (
    <details className="rounded-xl bg-slate-50 p-3 text-sm">
      <summary className="min-h-11 cursor-pointer font-semibold">{title}</summary>
      <ul className="mt-2 space-y-1">
        {rows.slice(0, SHOW).map((r, i) => (
          <li key={`${r.rowNumber}-${i}`} className="break-words text-slate-700">
            Row {r.rowNumber}: {r.message}
          </li>
        ))}
      </ul>
      {rows.length > SHOW && <p className="mt-2 text-slate-500">and {rows.length - SHOW} more</p>}
    </details>
  );
}

export function ImportCard() {
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState("");
  const busy = useRef(false);

  function choose(next: File | null) {
    if (busy.current) return; // the file being checked or imported must not change underneath the request
    setFile(next);
    setStage("idle");
    setReport(null);
    setError("");
  }

  async function run(kind: "check" | "import") {
    if (!file || busy.current) return;
    busy.current = true;
    setError("");
    setStage(kind === "check" ? "checking" : "importing");
    try {
      const result = kind === "check" ? await previewImport(file) : await commitImport(file);
      setReport(result);
      setStage(kind === "check" ? "checked" : "done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setStage(kind === "check" ? "idle" : "checked");
    } finally {
      busy.current = false;
    }
  }

  const working = stage === "checking" || stage === "importing";

  return (
    <section
      aria-label="Import from Excel"
      className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"
    >
      <h2 className="font-semibold">Import from Excel</h2>

      {stage !== "done" && (
        <>
          <label
            htmlFor="import-file"
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-400 px-3 text-center text-sm font-semibold text-navy"
          >
            {file ? "Choose another Excel file" : "Choose Excel file"}
          </label>
          <input
            id="import-file"
            type="file"
            accept=".xlsx"
            className="sr-only"
            disabled={working}
            onChange={(e) => choose(e.target.files?.[0] ?? null)}
          />
          {file && <p className="text-sm break-words text-slate-600">{file.name}</p>}
          <button
            type="button"
            disabled={!file || working}
            onClick={() => run("check")}
            className="h-12 w-full rounded-xl bg-navy text-base font-semibold text-white disabled:opacity-50"
          >
            {stage === "checking" ? "Checking..." : "Check file"}
          </button>
        </>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}

      {report && stage !== "done" && (
        <div className="space-y-3">
          {report.totalRows === 0 && report.skipped.length === 0 ? (
            <p className="text-sm text-slate-600">No rows to import in this file.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              <li className="font-semibold">Add {report.created.policies} policies</li>
              <li>Add {report.created.clients} new clients</li>
              <li>Add {report.created.vehicles} new vehicles</li>
              <li>{report.updated.policies} policies updated</li>
              <li>{report.unchanged} unchanged</li>
            </ul>
          )}
          {report.skipped.length > 0 && (
            <>
              <p className="text-sm font-semibold text-amber-700">
                {report.skipped.length} rows will be skipped
              </p>
              <RowList title="See skipped rows" rows={report.skipped} />
            </>
          )}
          <RowList title={`Warnings (${report.warnings.length})`} rows={report.warnings} />
          {report.notes.map((n) => (
            <p key={n} className="text-sm text-slate-600">
              {n}
            </p>
          ))}
          {report.ignoredColumns.length > 0 && (
            <p className="text-xs text-slate-500">
              Ignored columns: {report.ignoredColumns.join(", ")}
            </p>
          )}
          {report.totalRows > 0 || report.skipped.length > 0 ? (
            <button
              type="button"
              disabled={working || report.created.policies + report.updated.policies === 0}
              onClick={() => run("import")}
              className="h-12 w-full rounded-xl bg-teal text-base font-semibold text-white disabled:opacity-50"
            >
              {stage === "importing" ? "Importing..." : "Import now"}
            </button>
          ) : null}
        </div>
      )}

      {stage === "done" && report && (
        <div className="space-y-2" role="status">
          <p className="font-semibold text-green-700">Import finished</p>
          <p className="text-sm">
            Added {report.created.policies} policies and {report.created.clients} clients; updated{" "}
            {report.updated.policies}; unchanged {report.unchanged}; skipped {report.skipped.length}
            .
          </p>
          <button
            type="button"
            onClick={() => choose(null)}
            className="min-h-11 text-sm font-semibold text-navy underline"
          >
            Import another file
          </button>
        </div>
      )}
    </section>
  );
}
