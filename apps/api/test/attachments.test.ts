import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { NIL_UUID, authedApp, wipeBusinessData } from "./helpers";
import { gif, jpeg, pdf, png, uploadBody, webp } from "./images";

let app: Awaited<ReturnType<typeof authedApp>>["app"];
let cookies: Awaited<ReturnType<typeof authedApp>>["cookies"];
let uploadDir: string;
let dealId: string;

const filesOnDisk = (dir = uploadDir): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? filesOnDisk(join(dir, e.name)) : [join(dir, e.name)],
      )
    : [];

beforeAll(async () => {
  uploadDir = mkdtempSync(join(tmpdir(), "cm-uploads-"));
  ({ app, cookies } = await authedApp({ uploadDir }));
});
beforeEach(async () => {
  await wipeBusinessData();
  rmSync(uploadDir, { recursive: true, force: true });
  const res = await app.inject({
    method: "POST",
    url: "/api/deals",
    payload: { vehicle: { makeModel: "Activa" } },
    cookies,
  });
  dealId = res.json().id;
});
afterAll(async () => {
  rmSync(uploadDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

const upload = (
  file: Buffer,
  opts: Parameters<typeof uploadBody>[1] = {},
  id = dealId,
  withCookies = true,
) => {
  const { payload, headers } = uploadBody(file, opts);
  return app.inject({
    method: "POST",
    url: `/api/deals/${id}/attachments`,
    payload,
    headers,
    cookies: withCookies ? cookies : undefined,
  });
};
const file = (id: string, kind: "file" | "thumb" = "file") =>
  app.inject({ method: "GET", url: `/api/attachments/${id}/${kind}`, cookies });

describe("photos", () => {
  it("stores a resized JPEG and a thumbnail, and describes them", async () => {
    const res = await upload(await jpeg(3000, 2000));
    expect(res.statusCode).toBe(201);
    const a = res.json();
    expect(a).toMatchObject({ dealId, kind: "image", mime: "image/jpeg", caption: null });
    expect(a.url).toBe(`/api/attachments/${a.id}/file`);
    expect(a.thumbUrl).toBe(`/api/attachments/${a.id}/thumb`);
    expect(filesOnDisk()).toHaveLength(2);

    const full = await sharp((await file(a.id)).rawPayload).metadata();
    expect(full.width).toBe(1600);
    expect(full.height).toBe(1067);
    const thumb = await sharp((await file(a.id, "thumb")).rawPayload).metadata();
    expect(Math.max(thumb.width!, thumb.height!)).toBe(320);
  });

  it("does not enlarge small photos", async () => {
    const a = (await upload(await jpeg(400, 300))).json();
    const meta = await sharp((await file(a.id)).rawPayload).metadata();
    expect([meta.width, meta.height]).toEqual([400, 300]);
  });

  it("turns a rotated phone photo upright and strips its metadata", async () => {
    const a = (await upload(await jpeg(400, 200, 6))).json(); // EXIF orientation 6 = rotate 90 degrees
    const meta = await sharp((await file(a.id)).rawPayload).metadata();
    expect([meta.width, meta.height]).toEqual([200, 400]);
    expect(meta.orientation).toBeUndefined();
    expect(meta.exif).toBeUndefined();
  });

  it("accepts PNG, WebP and GIF and stores them as JPEG", async () => {
    for (const [name, buf] of [
      ["png", await png()],
      ["webp", await webp()],
      ["gif", gif()],
    ] as const) {
      const res = await upload(buf, { filename: `x.${name}`, mime: `image/${name}` });
      expect(res.statusCode, name).toBe(201);
      expect(res.json().mime, name).toBe("image/jpeg");
    }
  });

  it("serves files only to a logged-in user, inline and with nosniff", async () => {
    const a = (await upload(await jpeg(100, 100))).json();
    const res = await file(a.id);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("image/jpeg");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(String(res.headers["content-disposition"])).toMatch(/^inline/);
    expect((await app.inject({ method: "GET", url: a.url })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: a.thumbUrl })).statusCode).toBe(401);
  });

  it("never uses the uploaded file name on disk", async () => {
    await upload(await jpeg(100, 100), { filename: "../../evil name.jpg" });
    for (const f of filesOnDisk()) expect(f.toLowerCase()).not.toMatch(/evil/);
  });
});

describe("documents", () => {
  it("stores a PDF as is, with no thumbnail", async () => {
    const original = pdf();
    const res = await upload(original, { filename: "rc.pdf", mime: "application/pdf" });
    expect(res.statusCode).toBe(201);
    const a = res.json();
    expect(a).toMatchObject({
      kind: "pdf",
      mime: "application/pdf",
      thumbUrl: null,
      sizeBytes: original.length,
    });
    const served = await file(a.id);
    expect(served.headers["content-type"]).toBe("application/pdf");
    expect(served.rawPayload.equals(original)).toBe(true);
    expect((await file(a.id, "thumb")).statusCode).toBe(404);
  });
});

describe("things that are not allowed", () => {
  const rejected = async (
    res: Awaited<ReturnType<typeof upload>>,
    status: number,
    code: string,
  ) => {
    expect(res.statusCode).toBe(status);
    expect(res.json().error.code).toBe(code);
    expect(filesOnDisk()).toHaveLength(0);
    expect(await prisma.attachment.count()).toBe(0);
  };

  it("rejects a text file renamed .jpg, a zip, and an empty file", async () => {
    await rejected(
      await upload(Buffer.from("just some text"), { filename: "photo.jpg", mime: "image/jpeg" }),
      400,
      "unsupported_type",
    );
    await rejected(
      await upload(Buffer.from("PK\u0003\u0004 not a photo"), { filename: "a.jpg" }),
      400,
      "unsupported_type",
    );
    await rejected(await upload(Buffer.alloc(0)), 400, "unsupported_type");
  });

  it("rejects a corrupt image and leaves nothing behind", async () => {
    const broken = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      Buffer.from("this is not really a jpeg body at all".repeat(20)),
    ]);
    await rejected(await upload(broken), 400, "bad_image");
  });

  it("rejects files over 15 MB", async () => {
    const big = Buffer.concat([pdf(), Buffer.alloc(15 * 1024 * 1024 + 10)]);
    await rejected(await upload(big, { mime: "application/pdf" }), 413, "too_large");
  });

  it("rejects a request with no file or a differently named field", async () => {
    const wrong = await upload(await jpeg(10, 10), { field: "upload" });
    await rejected(wrong, 400, "no_file");
    const plain = await app.inject({
      method: "POST",
      url: `/api/deals/${dealId}/attachments`,
      payload: { hello: "world" },
      cookies,
    });
    await rejected(plain, 400, "no_file");
  });

  it("answers 404 for an unknown, deleted or non-uuid deal", async () => {
    await app.inject({ method: "DELETE", url: `/api/deals/${dealId}`, cookies });
    for (const id of [NIL_UUID, dealId, "nope"]) {
      expect((await upload(await jpeg(10, 10), {}, id)).statusCode, id).toBe(404);
    }
    expect(filesOnDisk()).toHaveLength(0);
  });

  it("requires a session", async () => {
    expect((await upload(await jpeg(10, 10), {}, dealId, false)).statusCode).toBe(401);
  });
});

describe("listing, captions and deleting", () => {
  it("lists oldest first and counts them on the deal", async () => {
    const a = (await upload(await jpeg(10, 10), { fields: { caption: "front" } })).json();
    const b = (await upload(await jpeg(20, 20), { fields: { caption: "back" } })).json();
    const list = (
      await app.inject({ method: "GET", url: `/api/deals/${dealId}/attachments`, cookies })
    ).json();
    expect(list.items.map((i: { id: string }) => i.id)).toEqual([a.id, b.id]);
    expect(list.items.map((i: { caption: string }) => i.caption)).toEqual(["front", "back"]);
    expect(
      (await app.inject({ method: "GET", url: `/api/deals/${dealId}`, cookies })).json()
        .attachmentCount,
    ).toBe(2);
  });

  it("edits and clears a caption", async () => {
    const a = (await upload(await jpeg(10, 10))).json();
    const set = await app.inject({
      method: "PATCH",
      url: `/api/attachments/${a.id}`,
      payload: { caption: "engine bay" },
      cookies,
    });
    expect(set.json().caption).toBe("engine bay");
    const cleared = await app.inject({
      method: "PATCH",
      url: `/api/attachments/${a.id}`,
      payload: { caption: "" },
      cookies,
    });
    expect(cleared.json().caption).toBeNull();
  });

  it("deletes the record and both files", async () => {
    const a = (await upload(await jpeg(100, 100))).json();
    expect(filesOnDisk()).toHaveLength(2);
    expect(
      (await app.inject({ method: "DELETE", url: `/api/attachments/${a.id}`, cookies })).statusCode,
    ).toBe(204);
    expect(filesOnDisk()).toHaveLength(0);
    expect(await prisma.attachment.count()).toBe(0);
    expect((await file(a.id)).statusCode).toBe(404);
    expect(
      (await app.inject({ method: "DELETE", url: `/api/attachments/${a.id}`, cookies })).statusCode,
    ).toBe(404);
  });

  it("hides the files of a deleted deal and brings them back on restore", async () => {
    const a = (await upload(await jpeg(100, 100))).json();
    await app.inject({ method: "DELETE", url: `/api/deals/${dealId}`, cookies });
    expect((await file(a.id)).statusCode).toBe(404);
    await app.inject({ method: "POST", url: `/api/deals/${dealId}/restore`, cookies });
    expect((await file(a.id)).statusCode).toBe(200);
  });

  it("answers 404 for unknown and non-uuid attachment ids, and refuses a stored path that leaves the upload folder", async () => {
    for (const id of [NIL_UUID, "nope"]) {
      expect((await file(id)).statusCode, id).toBe(404);
      expect(
        (
          await app.inject({
            method: "PATCH",
            url: `/api/attachments/${id}`,
            payload: { caption: "x" },
            cookies,
          })
        ).statusCode,
      ).toBe(404);
    }
    const evil = await prisma.attachment.create({
      data: { dealId, path: "../../../../etc/passwd", mime: "image/jpeg", sizeBytes: 1 },
    });
    expect((await file(evil.id)).statusCode).toBe(404);
  });

  it("requires a session for list, edit and delete", async () => {
    const a = (await upload(await jpeg(10, 10))).json();
    expect(
      (await app.inject({ method: "GET", url: `/api/deals/${dealId}/attachments` })).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/attachments/${a.id}`,
          payload: { caption: "x" },
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (await app.inject({ method: "DELETE", url: `/api/attachments/${a.id}` })).statusCode,
    ).toBe(401);
    expect(statSync(uploadDir).isDirectory()).toBe(true);
  });
});
