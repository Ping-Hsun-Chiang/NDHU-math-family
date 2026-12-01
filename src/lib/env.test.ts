import { describe, expect, it } from 'vitest'

import { isSecretKey, parseEnv } from '@/lib/env'

function fakeJwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`
}

describe('isSecretKey', () => {
  it('flags new-format secret keys', () => {
    expect(isSecretKey('sb_secret_abc123')).toBe(true)
  })

  it('flags legacy service_role JWTs', () => {
    expect(isSecretKey(fakeJwt({ role: 'service_role' }))).toBe(true)
  })

  it('accepts anon JWTs and publishable keys', () => {
    expect(isSecretKey(fakeJwt({ role: 'anon' }))).toBe(false)
    expect(isSecretKey('sb_publishable_abc123')).toBe(false)
  })

  it('does not throw on malformed tokens', () => {
    expect(isSecretKey('not.a-jwt.%%%')).toBe(false)
  })
})

describe('parseEnv', () => {
  it('accepts a valid public configuration', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: fakeJwt({ role: 'anon' }),
    })
    expect(result.ok).toBe(true)
  })

  it('reports missing variables', () => {
    const result = parseEnv({})
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors).toHaveLength(2)
  })

  it('rejects a service role key', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: fakeJwt({ role: 'service_role' }),
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join()).toContain('service role')
  })
})
