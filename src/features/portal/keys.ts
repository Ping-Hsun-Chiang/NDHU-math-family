import { meKeys } from '@/features/auth/queries'

export const memberRequestsKey = [...meKeys.all, 'member-requests'] as const
export const relationshipRequestsKey = [...meKeys.all, 'relationship-requests'] as const
