import type { PublicMember } from '@/features/public/api'

/** Client-side pre-check for a senior -> junior pair (the database re-validates). */
export function relationshipProblem(senior: PublicMember, junior: PublicMember): string | null {
  if (senior.id === junior.id) return '不能將自己設為自己的直屬'
  if (senior.familyId !== junior.familyId) return '不允許跨家族建立直屬關係'
  if (senior.studentYear >= junior.studentYear) {
    return '直屬學長姐的級別必須早於學弟妹，同級不能互為直屬'
  }
  return null
}
