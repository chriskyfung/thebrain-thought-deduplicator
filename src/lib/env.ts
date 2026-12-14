import { z } from 'zod';

const EnvSchema = z.object({
  VITE_API_BASE_URL: z.string().url().default('http://localhost:8001/api'),
});

type Env = z.infer<typeof EnvSchema>;

function parseEnv(raw: Record<string, string | undefined>): Env {
  return EnvSchema.parse(raw);
}

export const env = parseEnv(import.meta.env);

export type { Env };
