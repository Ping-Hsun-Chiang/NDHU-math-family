import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { fetchAccounts, fetchAdminLogs } from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { changedFields } from '@/features/admin/log-utils'
import { formatDateTime, formatNumber } from '@/lib/format'

const ALL = 'all'
const PAGE_SIZE = 50
const TARGETS: Record<string, string> = {
  members: '系友',
  families: '家族',
  relationships: '直屬關係',
  member_private_info: '內部資料',
  member_account_bindings: '帳號綁定',
  user_roles: '帳號權限',
  account_binding_requests: '認領申請',
  member_change_requests: '個人資料申請',
  relationship_change_requests: '直屬關係申請',
  import: '資料匯入',
}

function actionLabel(action: string): string {
  if (action === 'insert') return '新增'
  if (action === 'update') return '修改'
  if (action === 'delete') return '刪除'
  if (action.endsWith(':approve')) return '核准'
  if (action.endsWith(':reject')) return '拒絕'
  if (action.endsWith(':needs_revision')) return '退回補件'
  if (action === 'bind_account') return '綁定帳號'
  if (action === 'unbind_account') return '解除綁定'
  if (action === 'import_batch') return 'CSV 匯入'
  return action
}

export default function LogsAdminPage() {
  const [target, setTarget] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const logs = useQuery({
    queryKey: adminKeys.logs(target, page),
    queryFn: () => fetchAdminLogs({ targetType: target, page, pageSize: PAGE_SIZE }),
  })
  const accounts = useQuery({ queryKey: adminKeys.accounts(), queryFn: fetchAccounts })
  const who = (id: string | null) =>
    id ? (accounts.data?.find((a) => a.user_id === id)?.email ?? id) : '系統'
  const pageCount = Math.max(1, Math.ceil((logs.data?.total ?? 0) / PAGE_SIZE))

  return (
    <div className="grid gap-6">
      <PageHeader
        title="操作紀錄"
        description="所有正式資料的異動都會自動記錄，紀錄無法修改或刪除。"
      />
      <Select
        value={target ?? ALL}
        onValueChange={(v) => {
          setTarget(v === ALL ? null : v)
          setPage(1)
        }}
      >
        <SelectTrigger className="w-48" aria-label="操作對象">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>全部對象</SelectItem>
          {Object.entries(TARGETS).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {logs.isError ? (
        <ErrorState error={logs.error} />
      ) : logs.isPending ? (
        <ListSkeleton rows={8} />
      ) : logs.data.rows.length === 0 ? (
        <EmptyState title="沒有紀錄" />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">共 {formatNumber(logs.data.total)} 筆</p>
          <ul className="grid gap-2">
            {logs.data.rows.map((log) => (
              <li key={log.id} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium">{actionLabel(log.action)}</span>
                  <span>{TARGETS[log.target_type] ?? log.target_type}</span>
                  <span className="text-muted-foreground">{who(log.admin_id)}</span>
                  <span className="ml-auto text-muted-foreground">
                    {formatDateTime(log.created_at)}
                  </span>
                </div>
                {log.action === 'update' ? (
                  <p className="mt-1 text-muted-foreground">
                    變更欄位：{changedFields(log).join('、') || '—'}
                  </p>
                ) : null}
                <details className="mt-1">
                  <summary className="cursor-pointer text-muted-foreground">詳細資料</summary>
                  <pre className="mt-2 max-h-64 overflow-auto rounded bg-muted p-2 text-xs">
                    {JSON.stringify({ old: log.old_data, new: log.new_data }, null, 2)}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
          <nav aria-label="分頁" className="flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                setPage(page - 1)
              }}
            >
              <ChevronLeft />
              上一頁
            </Button>
            <span className="text-sm text-muted-foreground tabular-nums">
              {page} / {pageCount}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pageCount}
              onClick={() => {
                setPage(page + 1)
              }}
            >
              下一頁
              <ChevronRight />
            </Button>
          </nav>
        </>
      )}
    </div>
  )
}
