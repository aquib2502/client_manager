"use client";

import { useEffect, useRef, useState } from "react";
import {
  deleteAttachment,
  listAttachments,
  uploadAttachment,
  type AttachmentDto,
} from "../lib/dealsApi";
import { FileText, Trash2, Upload } from "./icons";

const MAX_BYTES = 15 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];

type Job = { key: number; file: File; error?: string; canRetry: boolean };

const refusal = (f: File) =>
  !TYPES.includes(f.type)
    ? "only photos and PDF files are allowed"
    : f.size > MAX_BYTES
      ? "larger than 15 MB"
      : undefined;

export function PhotoGrid({ dealId }: { dealId: string }) {
  const [items, setItems] = useState<AttachmentDto[] | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const nextKey = useRef(0);

  useEffect(() => {
    listAttachments(dealId)
      .then(setItems)
      .catch((e: Error) => setError(e.message));
  }, [dealId]);

  /** Uploads run one at a time: kinder to a phone connection, and the order is kept. */
  function send(job: Job) {
    queue.current = queue.current.then(async () => {
      try {
        const saved = await uploadAttachment(dealId, job.file);
        setItems((list) => [...(list ?? []), saved]);
        setJobs((list) => list.filter((j) => j.key !== job.key));
      } catch (e) {
        const message = (e as Error).message;
        setJobs((list) => list.map((j) => (j.key === job.key ? { ...j, error: message } : j)));
      }
    });
  }

  function add(files: FileList | File[]) {
    const added = Array.from(files).map((file) => {
      const problem = refusal(file);
      return { key: ++nextKey.current, file, error: problem, canRetry: !problem };
    });
    setJobs((list) => [...list, ...added]);
    added.filter((j) => j.canRetry).forEach(send);
  }

  function retry(job: Job) {
    setJobs((list) => list.map((j) => (j.key === job.key ? { ...j, error: undefined } : j)));
    send(job);
  }

  async function remove(id: string) {
    setConfirming(null);
    setError("");
    try {
      await deleteAttachment(id);
      setItems((list) => (list ?? []).filter((a) => a.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section aria-label="Photos and documents" className="card space-y-3 p-4 sm:p-5">
      <h3 className="text-lg font-bold text-ink">Photos and documents</h3>
      {error && (
        <p role="alert" className="alert-error">
          {error}
        </p>
      )}
      {items && items.length === 0 && (
        <p className="text-sm text-muted">No photos or documents yet.</p>
      )}
      {items && items.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.map((a) => (
            <li key={a.id} className="relative">
              <a
                href={a.url}
                target="_blank"
                rel="noreferrer"
                className="grid aspect-square place-items-center overflow-hidden rounded-xl border border-line bg-surface-2"
              >
                {a.thumbUrl ? (
                  // A private file behind the login cookie: next/image cannot fetch it.
                  <img src={a.thumbUrl} alt="Deal photo" className="size-full object-cover" />
                ) : (
                  <span className="flex flex-col items-center gap-1 text-xs font-bold text-muted">
                    <FileText size={28} aria-hidden /> PDF
                  </span>
                )}
              </a>
              {confirming === a.id ? (
                <button
                  type="button"
                  aria-label="Confirm delete file"
                  onClick={() => remove(a.id)}
                  className="btn btn-danger absolute inset-x-1 bottom-1 min-h-11 text-sm"
                >
                  Delete?
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Delete file"
                  onClick={() => setConfirming(a.id)}
                  className="absolute top-0 right-0 grid size-11 place-items-center rounded-xl bg-black/55 text-white"
                >
                  <Trash2 size={18} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {jobs.length > 0 && (
        <ul className="space-y-1 text-sm" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.key} className="flex items-center justify-between gap-2">
              <span className={`min-w-0 break-all ${j.error ? "text-danger" : "text-muted"}`}>
                {j.error ? `${j.file.name}: ${j.error}` : `Uploading ${j.file.name}...`}
              </span>
              {j.error && j.canRetry && (
                <button
                  type="button"
                  onClick={() => retry(j)}
                  className="min-h-11 shrink-0 px-2 font-bold text-accent-ink underline"
                >
                  Retry
                </button>
              )}
              {j.error && (
                <button
                  type="button"
                  aria-label={`Dismiss ${j.file.name}`}
                  onClick={() => setJobs((list) => list.filter((x) => x.key !== j.key))}
                  className="min-h-11 shrink-0 px-2 text-muted"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <label className="btn btn-ghost btn-lg w-full cursor-pointer">
        <Upload size={18} aria-hidden /> Add photos
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
    </section>
  );
}
