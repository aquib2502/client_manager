import { resolve } from "node:path";
import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  // Production: a self-contained server (apps/web/Dockerfile). Traced from the repo root so
  // the shared workspace package is included. API_URL is baked in at build time.
  output: "standalone",
  outputFileTracingRoot: resolve(process.cwd(), "../.."),
  // A big import can take a while; the default proxy timeout is 30 s.
  // Uploads pass through here too: the default keeps only 10 MB of a body, the API takes 16 MB.
  experimental: { proxyTimeout: 180_000, proxyClientMaxBodySize: 17 * 1024 * 1024 },
  transpilePackages: ["@cm/shared"],
  // Let a phone on the same Wi-Fi open the dev server (e.g. http://192.168.1.20:3000).
  // Without this, Next.js blocks its dev scripts for that address and the page never
  // becomes interactive, so login appears to do nothing.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default config;
