import type { PublicFamily, PublicMember, PublicRelationship } from '@/features/public/api'

export const FAMILY_A: PublicFamily = {
  id: 'f0000000-0000-4000-8000-00000000000a',
  name: '數論家',
  description: '測試用家族',
  memberCount: 4,
  yearCount: 3,
  yearMin: 110,
  yearMax: 112,
}

function member(id: string, name: string, studentYear: number): PublicMember {
  return {
    id,
    name,
    studentYear,
    familyId: FAMILY_A.id,
    familyName: FAMILY_A.name,
    photoPath: null,
    introduction: null,
    createdAt: '2026-12-01T00:00:00Z',
  }
}

export const SENIOR = member('a0000000-0000-4000-8000-000000000001', '陳學長', 110)
export const ME = {
  ...member('a0000000-0000-4000-8000-000000000002', '林本人', 111),
  introduction: '大家好，我是林本人。',
}
export const JUNIOR_1 = member('a0000000-0000-4000-8000-000000000003', '黃學妹', 112)
export const JUNIOR_2 = member('a0000000-0000-4000-8000-000000000004', '張學弟', 112)

export const RELATIONSHIPS: PublicRelationship[] = [
  { id: 'e1', seniorId: SENIOR.id, juniorId: ME.id, familyId: FAMILY_A.id },
  { id: 'e2', seniorId: ME.id, juniorId: JUNIOR_1.id, familyId: FAMILY_A.id },
  { id: 'e3', seniorId: ME.id, juniorId: JUNIOR_2.id, familyId: FAMILY_A.id },
]
