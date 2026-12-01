import { describe, expect, it } from 'vitest'

import { buildCsp } from '@/config/csp'

describe('buildCsp', () => {
  it('allows only self and the configured Supabase origin', () => {
    const csp = buildCsp('https://abc.supabase.co/')
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co")
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toContain('unsafe-eval')
  })

  it('falls back to self when no URL is configured', () => {
    expect(buildCsp(undefined)).toContain("connect-src 'self'; ")
  })
})
