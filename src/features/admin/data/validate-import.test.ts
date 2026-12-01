import { describe, expect, it } from 'vitest'

import { parseCsv, toCsv } from '@/features/admin/data/csv'
import { type ExistingData, validateImport } from '@/features/admin/data/validate-import'

const FAMILY = 'f0000000-0000-4000-8000-00000000000a'
const OTHER = 'f0000000-0000-4000-8000-00000000000b'
const SENIOR = 'a0000000-0000-4000-8000-000000000001'

const existing: ExistingData = {
  families: [
    { id: FAMILY, name: '甲家' },
    { id: OTHER, name: '乙家' },
  ],
  members: [
    { id: SENIOR, name: '學長', student_year: 100, family_id: FAMILY, deleted_at: null },
    {
      id: 'a0000000-0000-4000-8000-000000000002',
      name: '乙家人',
      student_year: 101,
      family_id: OTHER,
      deleted_at: null,
    },
  ],
  relationships: [],
}

const csv = (text: string) => parseCsv(text).rows

describe('parseCsv / toCsv', () => {
  it('round-trips with a BOM and quoted fields', () => {
    const out = toCsv([{ name: '王, 小明', student_year: 112 }], ['name', 'student_year'])
    expect(out.startsWith('﻿')).toBe(true)
    expect(parseCsv(out).rows).toEqual([{ name: '王, 小明', student_year: '112' }])
  })
})

describe('validateImport', () => {
  it('accepts a valid batch with refs and existing ids', () => {
    const result = validateImport(
      {
        families: [],
        members: csv('ref,name,student_year,family\nM1,學弟,101,甲家\nM2,學妹,102,甲家'),
        relationships: csv(`senior,junior\n${SENIOR},M1\nM1,M2\n${SENIOR},M2`),
      },
      existing,
    )
    expect(result.errors).toEqual([])
    expect(result.summary).toEqual({ families: 0, members: 2, relationships: 3 })
  })

  it('validates required fields and families', () => {
    const result = validateImport(
      {
        families: [],
        members: csv('name,student_year,family\n,101,甲家\n王,abc,甲家\n李,101,不存在'),
        relationships: [],
      },
      existing,
    )
    expect(result.errors.map((e) => e.row)).toEqual([2, 3, 4])
    expect(result.errors[2]?.message).toContain('找不到家族')
  })

  it('rejects unknown ids and references', () => {
    const result = validateImport(
      {
        families: [],
        members: csv(
          'id,name,student_year,family\na0000000-0000-4000-8000-0000000000ff,x,101,甲家',
        ),
        relationships: csv(`senior,junior\n${SENIOR},NOPE`),
      },
      existing,
    )
    expect(result.errors.map((e) => e.message)).toEqual([
      '找不到 id 為 a0000000-0000-4000-8000-0000000000ff 的系友',
      '找不到學弟妹「NOPE」',
    ])
  })

  it('rejects cross-family, year order and cycles', () => {
    const result = validateImport(
      {
        families: [],
        members: csv('ref,name,student_year,family\nA,甲A,101,甲家\nB,甲B,101,甲家'),
        relationships: csv(
          `senior,junior\n${SENIOR},a0000000-0000-4000-8000-000000000002\nA,B\nA,${SENIOR}`,
        ),
      },
      existing,
    )
    expect(result.errors.map((e) => e.message)).toEqual([
      '學長 與 乙家人 不同家族，不可建立直屬關係',
      '甲A（101 級）必須早於 甲B（101 級）',
      '甲A（101 級）必須早於 學長（100 級）',
    ])
  })

  it('warns about possible duplicate members', () => {
    const result = validateImport(
      {
        families: [],
        members: csv('name,student_year,family\n學長,100,甲家\n新人,101,甲家\n新人,101,甲家'),
        relationships: [],
      },
      existing,
    )
    expect(result.errors).toEqual([])
    expect(result.warnings.map((w) => w.row)).toEqual([2, 4])
  })

  it('allows new families referenced by name in the same batch', () => {
    const result = validateImport(
      {
        families: csv('name,description\n丙家,新家族'),
        members: csv('name,student_year,family\n丙一,110,丙家'),
        relationships: [],
      },
      existing,
    )
    expect(result.errors).toEqual([])
    expect(result.payload.families).toEqual([{ name: '丙家', description: '新家族' }])
  })
})
