import { request } from "./clientsApi";

export interface ImportReport {
  dryRun: boolean;
  totalRows: number;
  created: { clients: number; vehicles: number; policies: number };
  updated: { policies: number };
  unchanged: number;
  skipped: { rowNumber: number; message: string }[];
  warnings: { rowNumber: number; message: string }[];
  ignoredColumns: string[];
  notes: string[];
}

// No manual Content-Type: the browser must add the multipart boundary itself.
function upload(path: string, file: File, fetcher?: typeof fetch): Promise<ImportReport> {
  const body = new FormData();
  body.append("file", file, file.name);
  return request<ImportReport>(path, { method: "POST", body }, fetcher);
}

export const previewImport = (file: File, fetcher?: typeof fetch) =>
  upload("/api/import/preview", file, fetcher);

export const commitImport = (file: File, fetcher?: typeof fetch) =>
  upload("/api/import/commit", file, fetcher);
