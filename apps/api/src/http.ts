import type { FastifyReply } from "fastify";
import type { ZodError } from "zod";
import { z } from "zod";

export function fail(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
) {
  return reply.code(status).send({ error: { code, message, ...extra } });
}

export const notFound = (reply: FastifyReply) => fail(reply, 404, "not_found", "Not found");

/** First message per field, keyed by field name. */
export function zodFields(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    fields[key] ??= issue.message;
  }
  return fields;
}

export const validationError = (reply: FastifyReply, error: ZodError) =>
  fail(reply, 400, "validation_error", "Please check the highlighted fields", {
    fields: zodFields(error),
  });

export const isUuid = (value: string) => z.uuid().safeParse(value).success;

export const pagingSchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).catch(20),
  q: z.string().optional(),
});

export const MAX_QUERY_LENGTH = 100;

const BACKSLASH = String.fromCharCode(92);
/** Prisma's `contains` does not escape LIKE wildcards, so do it here: % and _ must match literally. */
export const escapeLike = (s: string) =>
  [...s].map((ch) => (ch === BACKSLASH || ch === "%" || ch === "_" ? BACKSLASH + ch : ch)).join("");
