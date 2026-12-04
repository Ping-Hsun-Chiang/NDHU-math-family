import type { AdminMemberQuery, FeedbackStatus } from '@/features/admin/admin-api'

export const adminKeys = {
  all: ['admin'] as const,
  overview: () => [...adminKeys.all, 'overview'] as const,
  families: () => [...adminKeys.all, 'families'] as const,
  members: (query: AdminMemberQuery) => [...adminKeys.all, 'members', query] as const,
  relationships: (familyId: string) => [...adminKeys.all, 'relationships', familyId] as const,
  member: (id: string) => [...adminKeys.all, 'member', id] as const,
  memberLinks: (id: string) => [...adminKeys.all, 'member-links', id] as const,
  feedback: (status: FeedbackStatus) => [...adminKeys.all, 'feedback', status] as const,
  logs: (targetType: string | null, page: number) =>
    [...adminKeys.all, 'logs', targetType, page] as const,
}
