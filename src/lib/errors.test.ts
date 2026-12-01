import { describe, expect, it } from 'vitest'

import { getErrorCode, toUserMessage } from '@/lib/errors'

describe('toUserMessage', () => {
  it('maps database business codes', () => {
    expect(toUserMessage({ message: 'REL_CROSS_FAMILY', code: '23514' })).toBe(
      '不允許跨家族建立直屬關係。',
    )
    expect(getErrorCode({ message: 'REL_CYCLE' })).toBe('REL_CYCLE')
  })

  it('falls back to SQLSTATE meaning', () => {
    expect(toUserMessage({ message: 'duplicate key value', code: '23505' })).toBe(
      '資料重複，可能已經存在。',
    )
  })

  it('never leaks raw database messages', () => {
    expect(toUserMessage({ message: 'relation "members" does not exist', code: '42P01' })).toBe(
      '發生錯誤，請稍後再試。',
    )
    expect(toUserMessage('oops')).toBe('發生錯誤，請稍後再試。')
    expect(getErrorCode(null)).toBeNull()
  })
})
