import { resolve } from "node:path";
import { loadEnv } from "./env";
import { prisma } from "./db";
import { buildApp } from "./app";

let env;
try {
  env = loadEnv(process.env);
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}

const app = buildApp({
  prisma,
  sessionSecret: env.SESSION_SECRET,
  secureCookies: env.NODE_ENV === "production",
  timeZone: env.APP_TIME_ZONE,
  uploadDir: env.UPLOAD_DIR ?? resolve(process.cwd(), "../../uploads"),
  trustProxy: env.TRUST_PROXY?.split(",").map((x) => x.trim()),
});
await app.listen({ port: env.PORT, host: "0.0.0.0" });
