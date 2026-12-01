import { describe, expect, it } from 'vitest'

import { relationshipProblem } from '@/features/public/rules'
import { JUNIOR_1, ME, SENIOR } from '@/test/fixtures'

describe('relationshipProblem', () => {
  it('enforces same family and an earlier senior 級', () => {
    expect(relationshipProblem(SENIOR, ME)).toBeNull()
    expect(relationshipProblem(JUNIOR_1, ME)).toMatch('級別必須早於')
    expect(relationshipProblem(SENIOR, { ...ME, familyId: 'other' })).toMatch('跨家族')
    expect(relationshipProblem(ME, ME)).toMatch('自己')
  })
})
