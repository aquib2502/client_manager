import Fastify from "fastify";
import { loadEnv } from "./env";

let env;
try {
  env = loadEnv(process.env);
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}

const app = Fastify({ logger: true });
await app.listen({ port: env.PORT, host: "0.0.0.0" });
