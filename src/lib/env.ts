import { z } from 'zod';

const EnvSchema = z.object({
  VITE_API_BASE_URL: z
    .union([
      z.string().startsWith('/'), // proxied relative path, e.g. /api or /api/v2
      z.string().url(), // absolute URL (direct mode, may be CORS-blocked)
    ])
    .default('/api/v2')
    .transform((value) => {
      // Keep a bare root path intact; strip trailing slashes everywhere else.
      return value === '/' ? value : value.replace(/\/+$/, '');
    }),
});

type Env = z.infer<typeof EnvSchema>;

export const DEFAULT_API_BASE_URL = '/api/v2';
export const LEGACY_API_BASE_URLS: string[] = [
  'http://localhost:8001/api',
  'http://localhost:8001',
];

export function parseEnv(raw: Record<string, string | undefined>): Env {
  return EnvSchema.parse(raw);
}

export const env = parseEnv(import.meta.env);

export type { Env };
