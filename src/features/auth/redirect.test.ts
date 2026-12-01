import { describe, expect, it } from 'vitest'

import { parseAccount } from '@/features/auth/api'
import { safeNextPath } from '@/features/auth/redirect'

describe('safeNextPath', () => {
  it('keeps in-app paths', () => {
    expect(safeNextPath('/admin/reviews?tab=1')).toBe('/admin/reviews?tab=1')
  })

  it('rejects external and protocol-relative destinations', () => {
    expect(safeNextPath('https://evil.example')).toBe('/portal')
    expect(safeNextPath('//evil.example')).toBe('/portal')
    expect(safeNextPath(String.raw`/\evil.example`)).toBe('/portal')
    expect(safeNextPath(null)).toBe('/portal')
  })
})

describe('parseAccount', () => {
  const account = {
    user_id: 'u',
    email: 'a@b.test',
    email_confirmed: true,
    role: null,
    is_super_admin: false,
    is_verified_member: false,
    member: null,
  }

  it('accepts a valid payload', () => {
    expect(parseAccount(account)).toEqual(account)
  })

  it('rejects unexpected roles and shapes', () => {
    expect(() => parseAccount({ ...account, role: 'root' })).toThrow()
    expect(() => parseAccount({ ...account, member: { id: 1 } })).toThrow()
    expect(() => parseAccount(null)).toThrow()
  })
})
