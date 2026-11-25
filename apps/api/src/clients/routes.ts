import type { FastifyInstance } from "fastify";
import type { Prisma, PrismaClient } from "@prisma/client";
import { clientInputSchema, mobileKey } from "@cm/shared";
import { MAX_QUERY_LENGTH, isUuid, notFound, pagingSchema, validationError } from "../http";

type Db = Pick<PrismaClient, "client" | "$queryRaw">;

const SELECT = {
  id: true,
  name: true,
  mobile: true,
  altMobile: true,
  email: true,
  address: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ClientSelect;

const FIELDS = ["name", "mobile", "altMobile", "email", "address", "notes"] as const;

const BACKSLASH = String.fromCharCode(92);
/** Prisma's `contains` does not escape LIKE wildcards, so do it here: % and _ must match literally. */
const escapeLike = (s: string) =>
  [...s].map((ch) => (ch === BACKSLASH || ch === "%" || ch === "_" ? BACKSLASH + ch : ch)).join("");

/** Ids of live clients whose mobile or alt mobile contains these digits (digits only, so no wildcards). */
async function idsByPhone(db: Db, key: string): Promise<string[]> {
  const like = `%${key}%`;
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM clients
    WHERE deleted_at IS NULL
      AND (regexp_replace(coalesce(mobile, ''), '[^0-9]', '', 'g') LIKE ${like}
        OR regexp_replace(coalesce(alt_mobile, ''), '[^0-9]', '', 'g') LIKE ${like})`;
  return rows.map((r) => r.id);
}

export function registerClientRoutes(app: FastifyInstance, db: Db): void {
  app.get("/api/clients", async (req) => {
    const { page, pageSize, q } = pagingSchema.parse(req.query);
    const term = (q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    const where: Prisma.ClientWhereInput = { deletedAt: null };
    if (term) {
      const key = mobileKey(term);
      const phoneIds = key.length >= 3 ? await idsByPhone(db, key) : [];
      where.OR = [
        { name: { contains: escapeLike(term), mode: "insensitive" } },
        { id: { in: phoneIds } },
      ];
    }
    const [items, total] = await Promise.all([
      db.client.findMany({
        where,
        select: SELECT,
        orderBy: [{ name: "asc" }, { createdAt: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.client.count({ where }),
    ]);
    return { items, total, page, pageSize };
  });

  app.get("/api/clients/duplicates", async (req) => {
    const { mobile } = req.query as { mobile?: string };
    const key = mobileKey(mobile ?? "");
    if (key.length < 7) return { items: [] };
    const ids = await idsByPhone(db, key);
    const items = await db.client.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, mobile: true },
      orderBy: { name: "asc" },
      take: 5,
    });
    return { items };
  });

  app.get("/api/clients/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const client = isUuid(id)
      ? await db.client.findFirst({ where: { id, deletedAt: null }, select: SELECT })
      : null;
    return client ?? notFound(reply);
  });

  app.post("/api/clients", async (req, reply) => {
    const parsed = clientInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) return validationError(reply, parsed.error);
    const client = await db.client.create({ data: parsed.data, select: SELECT });
    return reply.code(201).send(client);
  });

  app.patch("/api/clients/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const parsed = clientInputSchema.partial({ name: true }).safeParse(raw);
    if (!parsed.success) return validationError(reply, parsed.error);
    const data: Record<string, string | null> = {};
    for (const key of FIELDS) {
      if (!(key in raw)) continue;
      const value = parsed.data[key];
      if (value === undefined && key === "name") continue;
      data[key] = value ?? null; // an emptied field is cleared
    }
    const existing = await db.client.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) return notFound(reply);
    return db.client.update({ where: { id }, data, select: SELECT });
  });

  app.delete("/api/clients/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const { count } = await db.client.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return count === 0 ? notFound(reply) : reply.code(204).send();
  });

  app.post("/api/clients/:id/restore", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) return notFound(reply);
    const { count } = await db.client.updateMany({
      where: { id, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    if (count === 0) return notFound(reply);
    return db.client.findUnique({ where: { id }, select: SELECT });
  });
}
