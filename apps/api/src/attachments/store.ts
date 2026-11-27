import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import sharp from "sharp";

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const MAIN_MAX_PX = 1600;
const THUMB_MAX_PX = 320;

export class UploadError extends Error {
  constructor(
    public code: "unsupported_type" | "bad_image",
    message: string,
  ) {
    super(message);
  }
}

export type DetectedType = "jpeg" | "png" | "webp" | "gif" | "pdf";

/** What the bytes really are, from the file signature. The name and the browser's content type are not trusted. */
export function detectType(b: Buffer): DetectedType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (
    b.length >= 8 &&
    b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  if (
    b.length >= 12 &&
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  if (b.length >= 6 && ["GIF87a", "GIF89a"].includes(b.toString("ascii", 0, 6))) return "gif";
  if (b.length >= 5 && b.toString("ascii", 0, 5) === "%PDF-") return "pdf";
  return null;
}

export interface StoredFile {
  path: string; // relative to the upload folder
  thumbPath: string | null;
  mime: string;
  sizeBytes: number;
  kind: "image" | "pdf";
}

/** An absolute path inside the upload folder, or null if the stored path tries to leave it. */
export function safePath(uploadDir: string, relative: string): string | null {
  const root = resolve(uploadDir);
  const full = resolve(root, relative);
  return full.startsWith(root + sep) ? full : null;
}

export async function removeStored(
  uploadDir: string,
  ...relatives: (string | null)[]
): Promise<void> {
  for (const rel of relatives) {
    const full = rel ? safePath(uploadDir, rel) : null;
    if (full) await rm(full, { force: true });
  }
}

async function writeAtomically(full: string, data: Buffer): Promise<void> {
  await mkdir(dirname(full), { recursive: true });
  const temp = `${full}.tmp`;
  await writeFile(temp, data);
  await rename(temp, full);
}

/**
 * Validates and stores an upload. Photos are turned upright, stripped of metadata and resized to a
 * JPEG plus a thumbnail; PDFs are stored as is. Nothing is left on disk if anything fails.
 */
export async function storeUpload(
  uploadDir: string,
  buffer: Buffer,
  now: Date,
): Promise<StoredFile> {
  const type = detectType(buffer);
  if (!type) {
    throw new UploadError(
      "unsupported_type",
      "Only photos (JPEG, PNG, WebP, GIF) and PDF files are allowed",
    );
  }
  const id = randomUUID();
  const folder = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  if (type === "pdf") {
    const path = `${folder}/${id}.pdf`;
    try {
      await writeAtomically(safePath(uploadDir, path)!, buffer);
    } catch (err) {
      await removeStored(uploadDir, path, `${path}.tmp`);
      throw err;
    }
    return {
      path,
      thumbPath: null,
      mime: "application/pdf",
      sizeBytes: buffer.length,
      kind: "pdf",
    };
  }

  let main: Buffer;
  let thumb: Buffer;
  try {
    main = await sharp(buffer, { limitInputPixels: 100_000_000 })
      .rotate() // honour the phone's orientation, then the metadata is dropped
      .resize({ width: MAIN_MAX_PX, height: MAIN_MAX_PX, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    thumb = await sharp(main)
      .resize({ width: THUMB_MAX_PX, height: THUMB_MAX_PX, fit: "inside" })
      .jpeg({ quality: 75 })
      .toBuffer();
  } catch {
    throw new UploadError("bad_image", "This image could not be read. Try another photo.");
  }

  const path = `${folder}/${id}.jpg`;
  const thumbPath = `${folder}/${id}-thumb.jpg`;
  try {
    await writeAtomically(safePath(uploadDir, path)!, main);
    await writeAtomically(safePath(uploadDir, thumbPath)!, thumb);
  } catch (err) {
    await removeStored(uploadDir, path, thumbPath, `${path}.tmp`, `${thumbPath}.tmp`);
    throw err;
  }
  return { path, thumbPath, mime: "image/jpeg", sizeBytes: main.length, kind: "image" };
}
