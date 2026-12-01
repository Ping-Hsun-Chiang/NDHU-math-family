import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'

import { PageContainer } from '@/components/common/PageHeader'
import { ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { MyAccount } from '@/features/auth/api'
import { useMyAccount } from '@/features/auth/queries'

/**
 * UX-only guards: they keep people from landing on pages they cannot use.
 * Every permission is still enforced by RLS and RPC checks in the database.
 */
export function RequireSignIn({ children }: { children: (account: MyAccount) => ReactNode }) {
  const { isRestoring, isSignedIn, account, accountQuery } = useMyAccount()
  const location = useLocation()

  if (isRestoring || (isSignedIn && accountQuery.isPending)) {
    return (
      <PageContainer>
        <ListSkeleton rows={3} />
      </PageContainer>
    )
  }
  if (!isSignedIn) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  if (accountQuery.isError || !account) {
    return (
      <PageContainer>
        <ErrorState error={accountQuery.error} />
      </PageContainer>
    )
  }
  return <>{children(account)}</>
}

export function RequireSuperAdmin({ children }: { children: (account: MyAccount) => ReactNode }) {
  return (
    <RequireSignIn>
      {(account) =>
        account.is_super_admin ? (
          children(account)
        ) : (
          <PageContainer>
            <Alert>
              <AlertTitle>沒有權限</AlertTitle>
              <AlertDescription>
                此頁面僅限最高管理員使用。
                <Button asChild size="sm" variant="outline" className="mt-2">
                  <Link to="/portal">前往系友中心</Link>
                </Button>
              </AlertDescription>
            </Alert>
          </PageContainer>
        )
      }
    </RequireSignIn>
  )
}
