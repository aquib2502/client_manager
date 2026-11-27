import { createReadStream, existsSync } from "node:fs";
import type { Attachment, PrismaClient } from "@prisma/client";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { fail, isUuid, notFound, validationError } from "../http";
import { MAX_ATTACHMENT_BYTES, UploadError, removeStored, safePath, storeUpload } from "./store";

const captionSchema = z.object({
  caption: z
    .string()
    .nullish()
    .transform((v) => {
      const t = v?.trim();
      return t ? t : null;
    })
    .refine((v) => v === null || v.length <= 200, "Caption is too long (max 200)"),
});

export function toAttachmentDto(a: Attachment) {
  const kind = a.mime === "application/pdf" ? "pdf" : "image";
  return {
    id: a.id,
    dealId: a.dealId,
    policyId: a.policyId,
    kind,
    mime: a.mime,
    sizeBytes: a.sizeBytes,
    caption: a.caption,
    createdAt: a.createdAt,
    url: `/api/attachments/${a.id}/file`,
    thumbUrl: kind === "image" && a.thumbPath ? `/api/attachments/${a.id}/thumb` : null,
  };
}

export function registerAttachmentRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  uploadDir: string,
  now: () => Date,
): void {
  const dealAlive = async (id: string) =>
    isUuid(id) && (await db.vehicleDeal.count({ where: { id, deletedAt: null } })) > 0;

  /** An attachment is visible only while the deal (or policy) it belongs to is not deleted. */
  const findLive = async (id: string) => {
    if (!isUuid(id)) return null;
    const a = await db.attachment.findUnique({
      where: { id },
      include: { deal: { select: { deletedAt: true } }, policy: { select: { deletedAt: true } } },
    });
    if (!a) return null;
    const live = (a.deal && !a.deal.deletedAt) || (a.policy && !a.policy.deletedAt);
    return live ? a : null;
  };

  app.post("/api/deals/:id/attachments", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!(await dealAlive(id))) return notFound(reply);
    if (!req.isMultipart()) return fail(reply, 400, "no_file", "Choose a photo or PDF to upload");

    let buffer: Buffer;
    let caption: string | undefined;
    try {
      const part = await req.file({ limits: { fileSize: MAX_ATTACHMENT_BYTES } });
      if (!part || part.fieldname !== "file") {
        return fail(reply, 400, "no_file", "Choose a photo or PDF to upload");
      }
      buffer = await part.toBuffer();
      if (part.file.truncated)
        return fail(reply, 413, "too_large", "The file is larger than 15 MB");
      const field = part.fields.caption as { value?: unknown } | undefined;
      caption = typeof field?.value === "string" ? field.value : undefined;
    } catch (err) {
      if ((err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
        return fail(reply, 413, "too_large", "The file is larger than 15 MB");
      }
      return fail(reply, 400, "no_file", "Choose a photo or PDF to upload");
    }

    let stored;
    try {
      stored = await storeUpload(uploadDir, buffer, now());
    } catch (err) {
      if (err instanceof UploadError) return fail(reply, 400, err.code, err.message);
      throw err;
    }
    try {
      const created = await db.attachment.create({
        data: {
          dealId: id,
          path: stored.path,
          thumbPath: stored.thumbPath,
          mime: stored.mime,
          sizeBytes: stored.sizeBytes,
          caption: captionSchema.parse({ caption }).caption,
        },
      });
      return reply.code(201).send(toAttachmentDto(created));
    } catch (err) {
      await removeStored(uploadDir, stored.path, stored.thumbPath); // no orphan files if the record fails
      throw err;
    }
  });

  app.get("/api/deals/:id/attachments", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!(await dealAlive(id))) return notFound(reply);
    const rows = await db.attachment.findMany({
      where: { dealId: id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return { items: rows.map(toAttachmentDto) };
  });

  const serve = (thumb: boolean) => async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const a = await findLive(id);
    const rel = a ? (thumb ? a.thumbPath : a.path) : null;
    const full = rel ? safePath(uploadDir, rel) : null;
    if (!a || !full || !existsSync(full)) return notFound(reply);
    const isPdf = a.mime === "application/pdf";
    return reply
      .header("Content-Type", thumb ? "image/jpeg" : a.mime)
      .header("Content-Disposition", `inline; filename="${isPdf ? "document.pdf" : "photo.jpg"}"`)
      .header("X-Content-Type-Options", "nosniff")
      .header("Cache-Control", "private, max-age=3600")
      .send(createReadStream(full));
  };

  app.get("/api/attachments/:id/file", serve(false));
  app.get("/api/attachments/:id/thumb", serve(true));

  app.patch("/api/attachments/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const a = await findLive(id);
    if (!a) return notFound(reply);
    const parsed = captionSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(reply, parsed.error);
    const updated = await db.attachment.update({
      where: { id },
      data: { caption: parsed.data.caption },
    });
    return toAttachmentDto(updated);
  });

  app.delete("/api/attachments/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const a = await findLive(id);
    if (!a) return notFound(reply);
    await db.attachment.delete({ where: { id } });
    await removeStored(uploadDir, a.path, a.thumbPath);
    return reply.code(204).send();
  });
}
