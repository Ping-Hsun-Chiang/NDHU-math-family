import { describe, expect, it } from 'vitest'

import { collectPages, escapeLike, isUuid, toPublicMember } from '@/features/public/api'
import type { Database } from '@/lib/database.types'

type MemberRow = Database['public']['Views']['public_members']['Row']

describe('escapeLike', () => {
  it('escapes LIKE wildcards so search is literal', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\')
    expect(escapeLike('王小明')).toBe('王小明')
  })
})

describe('isUuid', () => {
  it('accepts well-formed ids and rejects filter injection', () => {
    expect(isUuid('a0000000-0000-4000-8000-000000000001')).toBe(true)
    expect(isUuid('x,senior_id.neq.null')).toBe(false)
    expect(isUuid('')).toBe(false)
  })
})

describe('toPublicMember', () => {
  it('maps view rows to camelCase members', () => {
    expect(
      toPublicMember({
        id: 'a0000000-0000-4000-8000-000000000001',
        name: '王小明',
        student_year: 112,
        family_id: 'f0000000-0000-4000-8000-000000000001',
        family_name: '數論家',
        photo_url: null,
        introduction: null,
        created_at: '2026-12-01T00:00:00Z',
      }),
    ).toEqual({
      id: 'a0000000-0000-4000-8000-000000000001',
      name: '王小明',
      studentYear: 112,
      familyId: 'f0000000-0000-4000-8000-000000000001',
      familyName: '數論家',
      photoPath: null,
      introduction: null,
      createdAt: '2026-12-01T00:00:00Z',
    })
  })

  it('rejects rows missing required columns', () => {
    expect(() =>
      toPublicMember({
        id: null,
        name: 'x',
        student_year: 1,
        family_id: 'f',
        family_name: 'f',
        photo_url: null,
        introduction: null,
        created_at: 'x',
      } as unknown as MemberRow),
    ).toThrow()
  })
})

describe('collectPages', () => {
  it('keeps reading until a short page so nothing is truncated', async () => {
    const all = Array.from({ length: 2500 }, (_, i) => i)
    const calls: [number, number][] = []
    const rows = await collectPages((from, to) => {
      calls.push([from, to])
      return Promise.resolve({ data: all.slice(from, to + 1), error: null })
    })
    expect(rows).toHaveLength(2500)
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ])
  })

  it('propagates errors', async () => {
    await expect(
      collectPages(() => Promise.resolve({ data: null, error: new Error('boom') })),
    ).rejects.toThrow('boom')
  })
})
