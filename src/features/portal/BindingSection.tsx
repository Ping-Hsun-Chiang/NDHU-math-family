import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { MemberPicker } from '@/components/common/MemberPicker'
import { ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { MyAccount } from '@/features/auth/api'
import { meKeys } from '@/features/auth/queries'
import {
  type BindingRequest,
  fetchMyBindingRequests,
  reviseBindingRequest,
  submitBindingRequest,
} from '@/features/portal/binding-api'
import type { PublicMember } from '@/features/public/api'
import { toUserMessage } from '@/lib/errors'
import { formatDateTime, formatYear } from '@/lib/format'

const bindingKey = [...meKeys.all, 'binding-requests'] as const

function ClaimForm({ revising }: { revising?: BindingRequest | undefined }) {
  const queryClient = useQueryClient()
  const [member, setMember] = useState<PublicMember | null>(revising?.member ?? null)
  const [message, setMessage] = useState(revising?.message ?? '')
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: async () => {
      if (!member) throw new Error('missing member')
      if (revising) await reviseBindingRequest(revising.id, member.id, message.trim())
      else await submitBindingRequest(member.id, message.trim())
    },
    onSuccess: async () => {
      toast.success(revising ? '已重新送出認領申請' : '已送出認領申請，請等待管理員審核')
      await queryClient.invalidateQueries({ queryKey: bindingKey })
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!member) {
          setError('請先選擇你的系友資料')
          return
        }
        if (!message.trim()) {
          setError('請填寫說明，方便管理員確認身分')
          return
        }
        setError(null)
        mutation.mutate()
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="claim-member">我的系友資料</Label>
        <MemberPicker id="claim-member" value={member} onChange={setMember} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="claim-message">身分說明</Label>
        <Textarea
          id="claim-message"
          maxLength={1000}
          rows={4}
          placeholder="例如：班級、入學年度、直屬學長姐姓名等可以協助確認身分的資訊（請勿填寫身分證字號等敏感資料）"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value)
          }}
        />
        <p className="text-xs text-muted-foreground">{message.length} / 1000</p>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" disabled={mutation.isPending} className="justify-self-start">
        {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
        {revising ? '重新送出' : '送出認領申請'}
      </Button>
    </form>
  )
}

export function BindingSection({ account }: { account: MyAccount }) {
  const requests = useQuery({ queryKey: bindingKey, queryFn: fetchMyBindingRequests })

  if (!account.email_confirmed) {
    return (
      <Alert>
        <AlertTitle>請先完成電子郵件驗證</AlertTitle>
        <AlertDescription>完成驗證後才能認領系友資料。</AlertDescription>
      </Alert>
    )
  }
  if (requests.isError) return <ErrorState error={requests.error} />
  if (requests.isPending) return <ListSkeleton rows={2} />

  const open = requests.data.find((r) => r.status === 'pending' || r.status === 'needs_revision')

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>認領系友資料</CardTitle>
          <CardDescription>
            找到自己的系友資料並送出認領申請。管理員確認身分並完成綁定後，你就能提出個人資料與直屬關係的修改申請。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {open?.status === 'pending' ? (
            <Alert>
              <AlertTitle>認領申請審核中</AlertTitle>
              <AlertDescription>
                你已申請認領「{open.member?.name ?? '（資料已移除）'}」，請等待管理員審核。
              </AlertDescription>
            </Alert>
          ) : open?.status === 'needs_revision' ? (
            <div className="grid gap-4">
              <Alert>
                <AlertTitle>管理員請你補充資料</AlertTitle>
                <AlertDescription>{open.reviewerNote}</AlertDescription>
              </Alert>
              <ClaimForm revising={open} />
            </div>
          ) : (
            <ClaimForm />
          )}
        </CardContent>
      </Card>

      {requests.data.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">認領申請紀錄</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {requests.data.map((r) => (
                <li key={r.id} className="rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    <span className="font-medium">
                      {r.member
                        ? `${r.member.name}（${formatYear(r.member.studentYear)}）`
                        : '（資料已移除）'}
                    </span>
                    <span className="ml-auto text-muted-foreground">
                      {formatDateTime(r.createdAt)}
                    </span>
                  </div>
                  {r.reviewerNote ? (
                    <p className="mt-2 text-muted-foreground">審核備註：{r.reviewerNote}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
