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

export interface PublicEnv {
  VITE_SUPABASE_URL: string
  VITE_SUPABASE_ANON_KEY: string
}

export type EnvResult = { ok: true; env: PublicEnv } | { ok: false; errors: string[] }

/** Hand-written validation keeps a schema library out of the initial bundle. */
export function parseEnv(source: Record<string, unknown>): EnvResult {
  const errors: string[] = []
  const url = source.VITE_SUPABASE_URL
  const key = source.VITE_SUPABASE_ANON_KEY

  let validUrl = false
  if (typeof url === 'string') {
    try {
      const parsed = new URL(url)
      validUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:'
    } catch {
      validUrl = false
    }
  }
  if (!validUrl) errors.push('VITE_SUPABASE_URL 必須是有效的網址')

  if (typeof key !== 'string' || key.length === 0) {
    errors.push('VITE_SUPABASE_ANON_KEY 不可為空')
  } else if (isSecretKey(key)) {
    errors.push('VITE_SUPABASE_ANON_KEY 不可使用 service role / secret key')
  }

  if (errors.length > 0 || typeof url !== 'string' || typeof key !== 'string') {
    return { ok: false, errors }
  }
  return { ok: true, env: { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } }
}

export const env = parseEnv(import.meta.env)
