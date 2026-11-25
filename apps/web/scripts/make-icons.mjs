// Generates the PWA icons into public/. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const svg = (radius, fontSize) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="#1F2A5A"/>
  <text x="256" y="256" text-anchor="middle" dominant-baseline="central"
        font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fontSize}" fill="#14B8A6">C</text>
</svg>`;

// "any" icons: rounded square. Maskable: full-bleed, letter kept inside the central safe zone.
await sharp(Buffer.from(svg(112, 300)))
  .resize(512, 512)
  .png()
  .toFile(join(out, "icon-512.png"));
await sharp(Buffer.from(svg(112, 300)))
  .resize(192, 192)
  .png()
  .toFile(join(out, "icon-192.png"));
await sharp(Buffer.from(svg(0, 240)))
  .resize(512, 512)
  .png()
  .toFile(join(out, "icon-maskable-512.png"));
console.log("icons written");
