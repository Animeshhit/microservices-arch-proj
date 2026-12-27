import { z } from "zod";

const serverEnvSchema = z.object({
  AUTH_SERVICE_URL: z.string().url().default("http://127.0.0.1:3003"),
  POST_IMAGE_SERVICE_URL: z.string().url().default("http://127.0.0.1:3005"),
  FAVIOURITE_SERVICE_URL: z.string().url().default("http://127.0.0.1:3004"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = serverEnvSchema.safeParse({
    AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || undefined,
    POST_IMAGE_SERVICE_URL: process.env.POST_IMAGE_SERVICE_URL || undefined,
    FAVIOURITE_SERVICE_URL: process.env.FAVIOURITE_SERVICE_URL || undefined,
    COOKIE_SECURE: process.env.COOKIE_SECURE || undefined,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  });

  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join(", ")}`
    );
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
