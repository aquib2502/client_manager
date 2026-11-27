"use client";

import { CheckCircle2, FileSpreadsheet, Upload } from "./icons";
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
    <details className="rounded-xl border border-line bg-surface-2 px-3 text-sm">
      <summary className="min-h-11 cursor-pointer font-bold">{title}</summary>
      <ul className="space-y-1 pb-3">
        {rows.slice(0, SHOW).map((r, i) => (
          <li key={`${r.rowNumber}-${i}`} className="break-words text-muted">
            Row {r.rowNumber}: {r.message}
          </li>
        ))}
      </ul>
      {rows.length > SHOW && <p className="mt-2 pb-3 text-subtle">and {rows.length - SHOW} more</p>}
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
      className="card space-y-3 p-4 sm:p-5"
    >
      <span className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent-ink">
        <Upload size={22} aria-hidden />
      </span>
      <div>
        <h2 className="text-base font-bold text-ink">Import from Excel</h2>
        <p className="text-sm text-muted">Check the file first, then import. Nothing changes until you do.</p>
      </div>

      {stage !== "done" && (
        <>
          <label
            htmlFor="import-file"
            className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong bg-surface-2 px-3 text-center text-sm font-bold text-accent-ink transition-colors hover:border-accent"
          >
            <FileSpreadsheet size={22} aria-hidden />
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
          {file && <p className="font-mono text-sm break-words text-muted">{file.name}</p>}
          <button
            type="button"
            disabled={!file || working}
            onClick={() => run("check")}
            className="btn btn-primary btn-lg w-full"
          >
            {stage === "checking" ? "Checking..." : "Check file"}
          </button>
        </>
      )}

      {error && (
        <p role="alert" className="alert-error">
          {error}
        </p>
      )}

      {report && stage !== "done" && (
        <div className="space-y-3">
          {report.totalRows === 0 && report.skipped.length === 0 ? (
            <p className="text-sm text-muted">No rows to import in this file.</p>
          ) : (
            <ul className="space-y-1 rounded-xl border border-line p-3 text-sm text-muted">
              <li className="font-bold text-ink">Add {report.created.policies} policies</li>
              <li>Add {report.created.clients} new clients</li>
              <li>Add {report.created.vehicles} new vehicles</li>
              <li>{report.updated.policies} policies updated</li>
              <li>{report.unchanged} unchanged</li>
            </ul>
          )}
          {report.skipped.length > 0 && (
            <>
              <p className="text-sm font-bold text-warn">
                {report.skipped.length} rows will be skipped
              </p>
              <RowList title="See skipped rows" rows={report.skipped} />
            </>
          )}
          <RowList title={`Warnings (${report.warnings.length})`} rows={report.warnings} />
          {report.notes.map((n) => (
            <p key={n} className="text-sm text-muted">
              {n}
            </p>
          ))}
          {report.ignoredColumns.length > 0 && (
            <p className="text-xs text-subtle">
              Ignored columns: {report.ignoredColumns.join(", ")}
            </p>
          )}
          {report.totalRows > 0 || report.skipped.length > 0 ? (
            <button
              type="button"
              disabled={working || report.created.policies + report.updated.policies === 0}
              onClick={() => run("import")}
              className="btn btn-accent btn-lg w-full"
            >
              {stage === "importing" ? "Importing..." : "Import now"}
            </button>
          ) : null}
        </div>
      )}

      {stage === "done" && report && (
        <div className="space-y-2" role="status">
          <p className="inline-flex items-center gap-1.5 font-bold text-ok">
            <CheckCircle2 size={18} aria-hidden /> Import finished
          </p>
          <p className="text-sm text-muted">
            Added {report.created.policies} policies and {report.created.clients} clients; updated{" "}
            {report.updated.policies}; unchanged {report.unchanged}; skipped {report.skipped.length}
            .
          </p>
          <button
            type="button"
            onClick={() => choose(null)}
            className="min-h-11 text-sm font-bold text-accent-ink underline"
          >
            Import another file
          </button>
        </div>
      )}
    </section>
  );
}
