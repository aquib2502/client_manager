import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  // A big import can take a while; the default proxy timeout is 30 s.
  experimental: { proxyTimeout: 180_000 },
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
