import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "must start with postgresql://"),
  SESSION_SECRET: z.string().min(32, "must be at least 32 characters"),
  TRUST_PROXY: z.string().optional(),
  UPLOAD_DIR: z.string().optional(),
  APP_TIME_ZONE: z
    .string()
    .optional()
    .refine(
      (tz) => {
        if (!tz) return true;
        try {
          new Intl.DateTimeFormat("en-CA", { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      },
      { message: "must be a valid IANA time zone, e.g. Asia/Kolkata" },
    ),
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment: ${problems.join("; ")}`);
  }
  return result.data;
}
