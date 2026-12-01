import { describe, expect, it } from 'vitest'

import { formatYear, formatYearRange, initialOf } from '@/lib/format'

describe('format', () => {
  it('formats 級 using 民國 year numbers', () => {
    expect(formatYear(112)).toBe('112 級')
    expect(formatYearRange(100, 113)).toBe('100–113 級')
    expect(formatYearRange(112, 112)).toBe('112 級')
    expect(formatYearRange(null, null)).toBe('尚無資料')
  })

  it('takes the first character of a name', () => {
    expect(initialOf(' 王小明')).toBe('王')
    expect(initialOf('')).toBe('?')
  })
})
