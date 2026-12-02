import { Loader2 } from 'lucide-react'
import { Link, Navigate, useSearchParams } from 'react-router'

import { PageContainer } from '@/components/common/PageHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useSession } from '@/features/auth/auth-context'

/**
 * Landing page for the email link. The Supabase client (PKCE flow) exchanges
 * the `?code=` automatically; this page only waits for the session.
 */
export default function AuthCallbackPage() {
  const session = useSession()
  const [params] = useSearchParams()
  const failed = params.get('error_description') ?? params.get('error')

  if (session) return <Navigate to="/admin" replace />

  return (
    <PageContainer>
      <div className="mx-auto max-w-md space-y-4 text-center">
        <h1 className="text-2xl font-semibold text-primary">登入驗證</h1>
        {failed ? (
          <Alert variant="destructive" className="text-left">
            <AlertTitle>驗證連結無效或已過期</AlertTitle>
            <AlertDescription>
              請回到登入頁重新寄送登入信，並用同一個瀏覽器打開信中的連結。
              <Button asChild size="sm" variant="outline" className="mt-2">
                <Link to="/login">回到登入頁</Link>
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <p className="flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            正在完成電子郵件驗證…
          </p>
        )}
        {!failed && session === null ? (
          <p className="text-sm text-muted-foreground">
            如果停留太久，請
            <Link to="/login" className="underline">
              回到登入頁
            </Link>
            改用驗證碼登入。
          </p>
        ) : null}
      </div>
    </PageContainer>
  )
}
