import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import { assertTestDatabase } from "./test/guard";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, "../..", "");
  assertTestDatabase(env.TEST_DATABASE_URL);
  return {
    test: {
      env: { ...env, DATABASE_URL: env.TEST_DATABASE_URL },
      fileParallelism: false,
    },
  };
});
