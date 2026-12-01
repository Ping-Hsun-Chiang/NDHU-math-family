import { describe, expect, it } from 'vitest'

import { safeNextPath } from '@/features/auth/redirect'

describe('safeNextPath', () => {
  it('keeps in-app paths', () => {
    expect(safeNextPath('/admin/reviews?tab=1')).toBe('/admin/reviews?tab=1')
  })

  it('rejects external and protocol-relative destinations', () => {
    expect(safeNextPath('https://evil.example')).toBe('/admin')
    expect(safeNextPath('//evil.example')).toBe('/admin')
    expect(safeNextPath(String.raw`/\evil.example`)).toBe('/admin')
    expect(safeNextPath(null)).toBe('/admin')
  })
})
