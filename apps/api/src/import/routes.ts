import type { PrismaClient } from "@prisma/client";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { fail } from "../http";
import { ImportError, parseWorkbook } from "./parse";
import { runImport } from "./run";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function registerImportRoutes(app: FastifyInstance, db: PrismaClient): void {
  const handle = (dryRun: boolean) => async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.isMultipart()) return fail(reply, 400, "no_file", "Choose an Excel file to upload");
    let buffer: Buffer;
    try {
      const part = await req.file({ limits: { fileSize: MAX_UPLOAD_BYTES } });
      if (!part || part.fieldname !== "file") {
        return fail(reply, 400, "no_file", "Choose an Excel file to upload");
      }
      buffer = await part.toBuffer();
      if (part.file.truncated || buffer.length > MAX_UPLOAD_BYTES) {
        return fail(reply, 413, "too_large", "The file is larger than 10 MB");
      }
    } catch (err) {
      if ((err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
        return fail(reply, 413, "too_large", "The file is larger than 10 MB");
      }
      return fail(reply, 400, "no_file", "Choose an Excel file to upload");
    }

    try {
      const parsed = await parseWorkbook(buffer);
      return await runImport(db, parsed, { dryRun });
    } catch (err) {
      if (err instanceof ImportError) return fail(reply, 400, "bad_file", err.message);
      throw err;
    }
  };

  app.post("/api/import/preview", handle(true));
  app.post("/api/import/commit", handle(false));
}
