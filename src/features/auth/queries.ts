import { useQuery } from '@tanstack/react-query'

import { fetchMyAccount } from '@/features/auth/api'
import { useSession } from '@/features/auth/auth-context'

export const meKeys = {
  all: ['me'] as const,
  account: (userId: string | undefined) => [...meKeys.all, 'account', userId] as const,
}

/**
 * The signed-in user's account status. Role and binding come from the database
 * via `get_my_account`; this is for display only — the database enforces access.
 */
export function useMyAccount() {
  const session = useSession()
  const userId = session?.user.id
  const query = useQuery({
    queryKey: meKeys.account(userId),
    queryFn: fetchMyAccount,
    enabled: Boolean(userId),
  })
  return {
    session,
    isRestoring: session === undefined,
    isSignedIn: Boolean(session),
    account: query.data ?? null,
    accountQuery: query,
  }
}
