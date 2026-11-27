import sharp from "sharp";

const colors = { r: 200, g: 60, b: 60 };

export const jpeg = (width: number, height: number, orientation?: number) =>
  sharp({ create: { width, height, channels: 3, background: colors } })
    .withMetadata(orientation ? { orientation } : {})
    .jpeg()
    .toBuffer();

export const png = (width = 40, height = 30) =>
  sharp({ create: { width, height, channels: 4, background: { ...colors, alpha: 0.5 } } })
    .png()
    .toBuffer();

export const webp = (width = 40, height = 30) =>
  sharp({ create: { width, height, channels: 3, background: colors } })
    .webp()
    .toBuffer();

/** A valid 1x1 GIF. */
export const gif = () =>
  Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/** The smallest thing that starts like a PDF (the server only checks the signature). */
export const pdf = () =>
  Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
  );

/** A multipart body with one file field and optional text fields (sent first, like a browser form). */
export function uploadBody(
  file: Buffer,
  opts: { filename?: string; field?: string; mime?: string; fields?: Record<string, string> } = {},
) {
  const boundary = "----cmuploadboundary9XfG2kQ";
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(opts.fields ?? {})) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${opts.field ?? "file"}"; filename="${opts.filename ?? "photo.jpg"}"\r\n` +
        `Content-Type: ${opts.mime ?? "image/jpeg"}\r\n\r\n`,
    ),
    file,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  );
  return {
    payload: Buffer.concat(parts),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
}
