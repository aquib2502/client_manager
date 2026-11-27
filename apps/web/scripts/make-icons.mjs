// Builds the logo files and app icons from scripts/logo-source.png (black logo on white).
// Run: node scripts/make-icons.mjs
//   public/logo.png        black logo, transparent background (light surfaces)
//   public/logo-white.png  white logo, transparent background (dark surfaces)
//   public/icon-*.png      PWA icons: white logo on the app's navy
//   app/icon.png           browser tab icon
//   app/favicon.ico        classic favicon (16, 32, 48 px) for browsers that ask for /favicon.ico
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "..", "public");
const app = join(here, "..", "app");
const SRC = join(here, "logo-source.png");
const NAVY = { r: 43, g: 43, b: 85 };

// Trim the white margin (keep a little air), then upscale 3x for sharp edges.
const trimmed = await sharp(SRC).flatten({ background: "#ffffff" }).trim({ threshold: 12 }).toBuffer();
// sharp runs resize before extend inside one pipeline, so pad in a separate step first.
const padded = await sharp(trimmed)
  .extend({ top: 6, bottom: 6, left: 6, right: 6, background: "#ffffff" })
  .toBuffer();
const meta = await sharp(padded).metadata();
const W = meta.width * 3;
const H = meta.height * 3;
const ink = await sharp(padded)
  .resize(W, H, { kernel: "lanczos3" })
  .flatten({ background: "#ffffff" })
  .greyscale()
  .extractChannel(0) // one channel: it becomes the alpha mask below
  .negate({ alpha: false }) // ink -> opaque, paper -> transparent
  .raw()
  .toBuffer();

/** The logo in one colour on a transparent background. */
const logo = (r, g, b) =>
  sharp({ create: { width: W, height: H, channels: 3, background: { r, g, b } } })
    .joinChannel(ink, { raw: { width: W, height: H, channels: 1 } })
    .png();

await logo(17, 17, 17).toFile(join(pub, "logo.png"));
await logo(255, 255, 255).toFile(join(pub, "logo-white.png"));
const white = await logo(255, 255, 255).toBuffer();

/** White logo on a navy (rounded) square, as a PNG buffer. */
async function iconPng(size, radius, logoShare) {
  const w = Math.round(size * logoShare);
  const mark = await sharp(white).resize({ width: w }).toBuffer();
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" rx="${size * radius}" fill="rgb(${NAVY.r},${NAVY.g},${NAVY.b})"/></svg>`,
  );
  return sharp(bg).composite([{ input: mark, gravity: "center" }]).png().toBuffer();
}
const icon = async (size, radius, logoShare, file) =>
  writeFile(file, await iconPng(size, radius, logoShare));

/** An .ico file holding PNG images (supported by every current browser and Windows). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // width
    e.writeUInt8(size >= 256 ? 0 : size, 1); // height
    e.writeUInt8(0, 2); // palette
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // colour planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

await icon(512, 0.22, 0.78, join(pub, "icon-512.png"));
await icon(192, 0.22, 0.78, join(pub, "icon-192.png"));
await icon(512, 0, 0.62, join(pub, "icon-maskable-512.png")); // full bleed; logo in the safe zone
await icon(96, 0.22, 0.84, join(app, "icon.png"));
const favicon = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, png: await iconPng(size, 0.18, 0.88) })),
);
await writeFile(join(app, "favicon.ico"), ico(favicon));
console.log("logo and icons written");
