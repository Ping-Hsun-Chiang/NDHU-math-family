import { MemberNode, YearNode } from '@/features/tree/nodes'

/** Defined once at module level so React Flow never sees a new object per render. */
export const nodeTypes = { member: MemberNode, year: YearNode }
