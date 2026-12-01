import { useQuery } from '@tanstack/react-query'

import { fetchIsAdmin } from '@/features/auth/api'
import { useSession } from '@/features/auth/auth-context'

export const meKeys = {
  all: ['me'] as const,
  isAdmin: (userId: string | undefined) => [...meKeys.all, 'is-admin', userId] as const,
}

/**
 * The signed-in admin session. Admin status comes from the database; this is
 * for display only — the database enforces every permission.
 */
export function useAdminSession() {
  const session = useSession()
  const userId = session?.user.id
  const query = useQuery({
    queryKey: meKeys.isAdmin(userId),
    queryFn: fetchIsAdmin,
    enabled: Boolean(userId),
  })
  return {
    session,
    isRestoring: session === undefined,
    isSignedIn: Boolean(session),
    isAdmin: query.data === true,
    adminQuery: query,
  }
}
