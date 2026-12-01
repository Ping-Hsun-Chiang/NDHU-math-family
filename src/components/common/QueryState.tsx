import { AlertCircle, Inbox } from 'lucide-react'
import type { ReactNode } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { toUserMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown
  onRetry?: () => void
  className?: string
}) {
  const configMissing = error instanceof Error && error.message.startsWith('Supabase 環境變數')
  return (
    <Alert variant="destructive" className={className}>
      <AlertCircle />
      <AlertTitle>{configMissing ? '尚未設定資料來源' : '資料載入失敗'}</AlertTitle>
      <AlertDescription>
        <p>
          {configMissing
            ? '網站尚未連接資料庫，請管理員設定 Supabase 環境變數。'
            : toUserMessage(error, '暫時無法取得資料，請稍後再試。')}
        </p>
        {onRetry && !configMissing ? (
          <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
            重試
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center',
        className,
      )}
    >
      <Inbox className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">{title}</p>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  )
}

export function ListSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('grid gap-3', className)} aria-busy="true" aria-label="載入中">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  )
}
