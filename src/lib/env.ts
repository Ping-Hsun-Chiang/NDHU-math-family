import { z } from 'zod'

/** Decode the payload of a JWT without verifying it (used only for a safety check). */
function decodeJwtRole(token: string): string | null {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const parsed: unknown = JSON.parse(json)
    if (typeof parsed === 'object' && parsed !== null && 'role' in parsed) {
      return typeof parsed.role === 'string' ? parsed.role : null
    }
    return null
  } catch {
    return null
  }
}

/**
 * The browser must only ever receive the public (anon / publishable) key.
 * Refuse to start if a secret / service-role key is configured by mistake.
 */
export function isSecretKey(key: string): boolean {
  return key.startsWith('sb_secret_') || decodeJwtRole(key) === 'service_role'
}

const envSchema = z.object({
  VITE_SUPABASE_URL: z.url({ error: 'VITE_SUPABASE_URL 必須是有效的網址' }),
  VITE_SUPABASE_ANON_KEY: z
    .string()
    .min(1, 'VITE_SUPABASE_ANON_KEY 不可為空')
    .refine((key) => !isSecretKey(key), {
      error: 'VITE_SUPABASE_ANON_KEY 不可使用 service role / secret key',
    }),
})

export type PublicEnv = z.infer<typeof envSchema>

export type EnvResult = { ok: true; env: PublicEnv } | { ok: false; errors: string[] }

export function parseEnv(source: Record<string, unknown>): EnvResult {
  const result = envSchema.safeParse(source)
  if (result.success) return { ok: true, env: result.data }
  return { ok: false, errors: result.error.issues.map((issue) => issue.message) }
}

export const env = parseEnv(import.meta.env)
