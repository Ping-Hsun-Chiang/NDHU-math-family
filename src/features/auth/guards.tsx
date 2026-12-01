import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { PageContainer } from '@/components/common/PageHeader'
import { ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useAdminSession } from '@/features/auth/queries'
import { useSignOut } from '@/features/auth/use-sign-out'

/**
 * UX-only guard for the admin area. Every permission is still enforced by RLS
 * and function checks in the database.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { isRestoring, isSignedIn, isAdmin, adminQuery } = useAdminSession()
  const location = useLocation()
  const handleSignOut = useSignOut()

  if (isRestoring || (isSignedIn && adminQuery.isPending)) {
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
  if (adminQuery.isError) {
    return (
      <PageContainer>
        <ErrorState error={adminQuery.error} />
      </PageContainer>
    )
  }
  if (!isAdmin) {
    return (
      <PageContainer>
        <Alert>
          <AlertTitle>沒有權限</AlertTitle>
          <AlertDescription>
            此帳號不是管理員。
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                void handleSignOut()
              }}
            >
              登出
            </Button>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }
  return <>{children}</>
}
