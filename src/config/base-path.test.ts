import { describe, expect, it } from 'vitest'

import { normalizeBasePath } from '@/config/base-path'

describe('normalizeBasePath', () => {
  it.each([
    ['/NDHU-math-family/', '/NDHU-math-family/'],
    ['NDHU-math-family', '/NDHU-math-family/'],
    ['/NDHU-math-family', '/NDHU-math-family/'],
    ['  //NDHU-math-family//  ', '/NDHU-math-family/'],
    ['/', '/'],
    ['', '/'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeBasePath(input)).toBe(expected)
  })
})
