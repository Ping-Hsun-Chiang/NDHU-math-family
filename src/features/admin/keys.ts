import type { AdminMemberQuery, ReviewKind } from '@/features/admin/admin-api'
import type { RequestStatus } from '@/lib/status'

export const adminKeys = {
  all: ['admin'] as const,
  overview: () => [...adminKeys.all, 'overview'] as const,
  families: () => [...adminKeys.all, 'families'] as const,
  members: (query: AdminMemberQuery) => [...adminKeys.all, 'members', query] as const,
  member: (id: string) => [...adminKeys.all, 'member', id] as const,
  privateInfo: (id: string) => [...adminKeys.all, 'private', id] as const,
  relationships: (familyId: string) => [...adminKeys.all, 'relationships', familyId] as const,
  accounts: () => [...adminKeys.all, 'accounts'] as const,
  reviews: (kind: ReviewKind, status: RequestStatus) =>
    [...adminKeys.all, 'reviews', kind, status] as const,
  logs: (targetType: string | null, page: number) =>
    [...adminKeys.all, 'logs', targetType, page] as const,
}
