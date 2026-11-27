// Builds the logo files and app icons from scripts/logo-source.png (black logo on white).
// Run: node scripts/make-icons.mjs
//   public/logo.png        black logo, transparent background (light surfaces)
//   public/logo-white.png  white logo, transparent background (dark surfaces)
//   public/icon-*.png      PWA icons: white logo on the app's navy
//   app/icon.png           browser tab icon
import sharp from "sharp";
import { fileURLToPath } from "node:url";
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

async function icon(size, radius, logoShare, file) {
  const w = Math.round(size * logoShare);
  const mark = await sharp(white).resize({ width: w }).toBuffer();
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" rx="${size * radius}" fill="rgb(${NAVY.r},${NAVY.g},${NAVY.b})"/></svg>`,
  );
  await sharp(bg).composite([{ input: mark, gravity: "center" }]).png().toFile(file);
}

await icon(512, 0.22, 0.78, join(pub, "icon-512.png"));
await icon(192, 0.22, 0.78, join(pub, "icon-192.png"));
await icon(512, 0, 0.62, join(pub, "icon-maskable-512.png")); // full bleed; logo in the safe zone
await icon(96, 0.22, 0.84, join(app, "icon.png"));
console.log("logo and icons written");
