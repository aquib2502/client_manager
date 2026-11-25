import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  // A big import can take a while; the default proxy timeout is 30 s.
  experimental: { proxyTimeout: 180_000 },
  transpilePackages: ["@cm/shared"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default config;
