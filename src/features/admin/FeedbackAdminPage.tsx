import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  deleteFeedback,
  fetchFeedback,
  type FeedbackStatus,
  setFeedbackStatus,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { useAdminSession } from '@/features/auth/queries'
import { fetchMembersByIds } from '@/features/public/api'
import { toUserMessage } from '@/lib/errors'
import { formatDateTime, formatYear } from '@/lib/format'
import { useState } from 'react'

export default function FeedbackAdminPage() {
  const queryClient = useQueryClient()
  const { session } = useAdminSession()
  const [status, setStatus] = useState<FeedbackStatus>('new')
  const feedback = useQuery({
    queryKey: adminKeys.feedback(status),
    queryFn: () => fetchFeedback(status),
  })
  const memberIds = [
    ...new Set((feedback.data ?? []).flatMap((f) => (f.member_id ? [f.member_id] : []))),
  ]
  const members = useQuery({
    queryKey: ['public', 'members-by-id', memberIds.sort()],
    queryFn: () => fetchMembersByIds(memberIds),
    enabled: memberIds.length > 0,
  })

  const update = useMutation({
    mutationFn: ({ id, next }: { id: string; next: FeedbackStatus }) =>
      setFeedbackStatus(id, next, session?.user.id ?? ''),
    onSuccess: async (_, { next }) => {
      toast.success(next === 'done' ? '已標記為已處理' : '已移回未處理')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
    },
    onError: (e) => toast.error(toUserMessage(e)),
  })
  const remove = useMutation({
    mutationFn: deleteFeedback,
    onSuccess: async () => {
      toast.success('已刪除留言')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
    },
    onError: (e) => toast.error(toUserMessage(e)),
  })

  return (
    <div className="grid gap-6">
      <PageHeader
        title="留言"
        description="訪客從「資料更正」送出的留言。依內容修改資料後，標記為已處理。"
      />
      <Tabs
        value={status}
        onValueChange={(v) => {
          setStatus(v as FeedbackStatus)
        }}
      >
        <TabsList>
          <TabsTrigger value="new">未處理</TabsTrigger>
          <TabsTrigger value="done">已處理</TabsTrigger>
        </TabsList>
      </Tabs>

      {feedback.isError ? (
        <ErrorState error={feedback.error} />
      ) : feedback.isPending ? (
        <ListSkeleton rows={3} />
      ) : feedback.data.length === 0 ? (
        <EmptyState title={status === 'new' ? '沒有未處理的留言' : '沒有已處理的留言'} />
      ) : (
        <ul className="grid gap-4">
          {feedback.data.map((item) => {
            const member = members.data?.find((m) => m.id === item.member_id)
            return (
              <li key={item.id}>
                <Card>
                  <CardHeader className="gap-2">
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                      {item.sender_name ?? '匿名'}
                      {item.contact ? (
                        <span className="text-sm font-normal text-muted-foreground">
                          {item.contact}
                        </span>
                      ) : null}
                      <span className="ml-auto text-sm font-normal text-muted-foreground">
                        {formatDateTime(item.created_at)}
                      </span>
                    </CardTitle>
                    {member ? (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        相關系友：
                        <Badge variant="secondary">
                          {member.name}（{formatYear(member.studentYear)}・{member.familyName}）
                        </Badge>
                        <Button asChild variant="link" size="sm" className="h-auto px-0">
                          <Link to={`/admin/members?q=${encodeURIComponent(member.name)}`}>
                            <Pencil />
                            修改此人資料
                          </Link>
                        </Button>
                      </div>
                    ) : null}
                  </CardHeader>
                  <CardContent className="grid gap-3">
                    <p className="whitespace-pre-line">{item.message}</p>
                    <div className="flex flex-wrap gap-2">
                      {item.status === 'new' ? (
                        <Button
                          size="sm"
                          disabled={update.isPending}
                          onClick={() => {
                            update.mutate({ id: item.id, next: 'done' })
                          }}
                        >
                          <Check />
                          標記為已處理
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={update.isPending}
                          onClick={() => {
                            update.mutate({ id: item.id, next: 'new' })
                          }}
                        >
                          <RotateCcw />
                          移回未處理
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm('確定要刪除這則留言嗎？')) remove.mutate(item.id)
                        }}
                      >
                        <Trash2 />
                        刪除
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
