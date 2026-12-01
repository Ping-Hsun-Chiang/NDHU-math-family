import { isRouteErrorResponse, Link, useRouteError } from 'react-router'

import { Button } from '@/components/ui/button'

export default function RouteErrorPage() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : '發生未預期的錯誤'

  return (
    <section
      role="alert"
      className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <h1 className="text-xl font-semibold text-primary">頁面載入失敗</h1>
      <p className="text-muted-foreground">{message}</p>
      <Button asChild>
        <Link to="/">回到首頁</Link>
      </Button>
    </section>
  )
}
