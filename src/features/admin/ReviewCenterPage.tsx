import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Check, Loader2, RotateCcw, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  type AccountRow,
  type BindingReviewItem,
  fetchAccounts,
  fetchAllFamilies,
  fetchBindingReviews,
  fetchMembersByIdsAdmin,
  fetchProfileReviews,
  fetchRelationshipReviews,
  type MemberRow,
  type ProfileReviewItem,
  type RelationshipReviewItem,
  type ReviewDecision,
  type ReviewKind,
  reviewRequest,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { signPhoto } from '@/features/portal/request-api'
import { toUserMessage } from '@/lib/errors'
import { formatDateTime, formatYear } from '@/lib/format'
import { type RequestStatus, STATUS_LABEL } from '@/lib/status'

const KINDS: { value: ReviewKind; label: string }[] = [
  { value: 'binding', label: '身分認領' },
  { value: 'profile', label: '個人資料' },
  { value: 'relationship', label: '直屬關係' },
]

const FIELD_LABEL: Record<string, string> = {
  name: '姓名',
  student_year: '級別',
  family_id: '家族',
  photo_url: '照片',
  introduction: '個人介紹',
  show_photo: '公開照片',
  show_introduction: '公開介紹',
}

const RELATIONSHIP_LABEL = { add: '新增', update: '修改', delete: '刪除' } as const

function isReviewKind(value: string | null): value is ReviewKind {
  return KINDS.some((k) => k.value === value)
}

interface Lookups {
  accounts: Map<string, AccountRow>
  members: Map<string, MemberRow>
  familyName: (id: unknown) => string
}

function Requester({ id, lookups }: { id: string; lookups: Lookups }) {
  const account = lookups.accounts.get(id)
  return (
    <span>
      <span className="font-medium">{account?.member_name ?? '未綁定帳號'}</span>
      <span className="ml-1 text-muted-foreground">{account?.email ?? id}</span>
    </span>
  )
}

function memberLabel(member: MemberRow | undefined): string {
  if (!member) return '（找不到資料）'
  const flags = member.deleted_at ? '・已刪除' : member.is_active ? '' : '・停用'
  return `${member.name}（${formatYear(member.student_year)}${flags}）`
}

function ReviewActions({
  kind,
  id,
  status,
}: {
  kind: ReviewKind
  id: string
  status: RequestStatus
}) {
  const queryClient = useQueryClient()
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: (decision: ReviewDecision) => reviewRequest(kind, id, decision, note.trim()),
    onSuccess: async (_, decision) => {
      toast.success(
        decision === 'approve' ? '已核准' : decision === 'reject' ? '已拒絕' : '已退回補件',
      )
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['public'] })
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  if (status !== 'pending') return null

  const decide = (decision: ReviewDecision) => {
    if (decision !== 'approve' && !note.trim()) {
      setError('拒絕或退回補件時必須填寫審核備註')
      return
    }
    setError(null)
    mutation.mutate(decision)
  }

  return (
    <div className="mt-4 grid gap-2 border-t pt-4">
      <Label htmlFor={`note-${id}`}>審核備註</Label>
      <Textarea
        id={`note-${id}`}
        rows={2}
        maxLength={1000}
        placeholder="核准可留空；拒絕或退回補件請說明原因"
        value={note}
        onChange={(e) => {
          setNote(e.target.value)
        }}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={mutation.isPending}
          onClick={() => {
            decide('approve')
          }}
        >
          {mutation.isPending ? <Loader2 className="animate-spin" /> : <Check />}
          核准
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={mutation.isPending}
          onClick={() => {
            decide('needs_revision')
          }}
        >
          <RotateCcw />
          退回補件
        </Button>
        <Button
          size="sm"
          variant="destructive"
          disabled={mutation.isPending}
          onClick={() => {
            decide('reject')
          }}
        >
          <X />
          拒絕
        </Button>
      </div>
    </div>
  )
}

function ReviewCard({
  title,
  status,
  createdAt,
  requester,
  children,
  actions,
}: {
  title: ReactNode
  status: RequestStatus
  createdAt: string
  requester: ReactNode
  children: ReactNode
  actions: ReactNode
}) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <StatusBadge status={status} />
          {title}
        </CardTitle>
        <div className="flex flex-wrap gap-x-4 text-sm">
          <span>申請人：{requester}</span>
          <span className="text-muted-foreground">申請時間：{formatDateTime(createdAt)}</span>
        </div>
      </CardHeader>
      <CardContent className="text-sm">
        {children}
        {actions}
      </CardContent>
    </Card>
  )
}

function ReviewerNote({ note }: { note: string | null }) {
  return note ? <p className="mt-2">審核備註：{note}</p> : null
}

function BindingCard({ item, lookups }: { item: BindingReviewItem; lookups: Lookups }) {
  const member = lookups.members.get(item.memberId)
  return (
    <ReviewCard
      title="身分認領"
      status={item.status}
      createdAt={item.createdAt}
      requester={<Requester id={item.requesterId} lookups={lookups} />}
      actions={<ReviewActions kind="binding" id={item.id} status={item.status} />}
    >
      <p>
        認領對象：<span className="font-medium">{memberLabel(member)}</span>
        {member ? <span className="ml-2">{lookups.familyName(member.family_id)}</span> : null}
      </p>
      {member?.auth_user_id ? (
        <p className="mt-1 text-destructive">注意：此系友已綁定其他帳號。</p>
      ) : null}
      <p className="mt-2 whitespace-pre-line">身分說明：{item.message}</p>
      <ReviewerNote note={item.reviewerNote} />
    </ReviewCard>
  )
}

function PhotoPreview({ path, name }: { path: string; name: string }) {
  const url = useQuery({ queryKey: ['photo-preview', path], queryFn: () => signPhoto(path) })
  return <MemberAvatar name={name} src={url.data ?? undefined} className="size-16" />
}

function describe(key: string, value: unknown, lookups: Lookups): ReactNode {
  if (value === null || value === undefined || value === '') return '（空白）'
  if (key === 'family_id') return lookups.familyName(value)
  if (key === 'student_year' && typeof value === 'number') return formatYear(value)
  if (typeof value === 'boolean') return value ? '公開' : '不公開'
  if (key === 'photo_url' && typeof value === 'string')
    return <PhotoPreview path={value} name="照片" />
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function ProfileCard({ item, lookups }: { item: ProfileReviewItem; lookups: Lookups }) {
  const member = lookups.members.get(item.memberId)
  const snapshotVersion = item.currentData.version
  const stale = member !== undefined && member.version !== snapshotVersion
  return (
    <ReviewCard
      title={`個人資料修改：${member?.name ?? ''}`}
      status={item.status}
      createdAt={item.createdAt}
      requester={<Requester id={item.requesterId} lookups={lookups} />}
      actions={<ReviewActions kind="profile" id={item.id} status={item.status} />}
    >
      {stale && item.status === 'pending' ? (
        <Alert variant="destructive" className="mb-3">
          <AlertTriangle />
          <AlertTitle>正式資料在申請後已被修改</AlertTitle>
          <AlertDescription>
            為避免覆蓋新資料，系統不允許直接核准。請退回補件，讓申請人依最新資料重新確認。
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 pr-4 font-normal">欄位</th>
              <th className="py-1 pr-4 font-normal">申請時資料</th>
              <th className="py-1 pr-4 font-normal">目前正式資料</th>
              <th className="py-1 font-normal">申請修改為</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(item.proposedData).map(([key, value]) => {
              const now = member ? (member as unknown as Record<string, unknown>)[key] : undefined
              const before = item.currentData[key]
              return (
                <tr key={key} className="border-t align-top">
                  <td className="py-2 pr-4 text-muted-foreground">{FIELD_LABEL[key] ?? key}</td>
                  <td className="py-2 pr-4">{describe(key, before, lookups)}</td>
                  <td
                    className={
                      JSON.stringify(now) !== JSON.stringify(before)
                        ? 'py-2 pr-4 font-medium text-destructive'
                        : 'py-2 pr-4'
                    }
                  >
                    {describe(key, now, lookups)}
                  </td>
                  <td className="py-2 font-medium text-primary">{describe(key, value, lookups)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 whitespace-pre-line">申請原因：{item.reason}</p>
      <ReviewerNote note={item.reviewerNote} />
    </ReviewCard>
  )
}

function RelationshipCard({ item, lookups }: { item: RelationshipReviewItem; lookups: Lookups }) {
  const senior = lookups.members.get(item.seniorId)
  const junior = lookups.members.get(item.juniorId)
  const before = item.currentData
  const beforeSenior =
    typeof before?.senior_id === 'string' ? lookups.members.get(before.senior_id) : undefined
  const beforeJunior =
    typeof before?.junior_id === 'string' ? lookups.members.get(before.junior_id) : undefined
  const crossFamily = senior && junior && senior.family_id !== junior.family_id
  const badOrder = senior && junior && senior.student_year >= junior.student_year
  return (
    <ReviewCard
      title={`${RELATIONSHIP_LABEL[item.requestType]}直屬關係`}
      status={item.status}
      createdAt={item.createdAt}
      requester={<Requester id={item.requesterId} lookups={lookups} />}
      actions={<ReviewActions kind="relationship" id={item.id} status={item.status} />}
    >
      {item.requestType === 'update' ? (
        <p className="text-muted-foreground">
          原本：{memberLabel(beforeSenior)} → {memberLabel(beforeJunior)}
        </p>
      ) : null}
      <p className="mt-1">
        {item.requestType === 'delete' ? '刪除：' : '學長姐 → 學弟妹：'}
        <span className="font-medium">{memberLabel(senior)}</span>
        {' → '}
        <span className="font-medium">{memberLabel(junior)}</span>
        {senior ? (
          <Badge variant="outline" className="ml-2">
            {lookups.familyName(senior.family_id)}
          </Badge>
        ) : null}
      </p>
      {item.status === 'pending' && item.requestType !== 'delete' && (crossFamily || badOrder) ? (
        <p className="mt-2 text-destructive">
          {crossFamily ? '雙方不同家族。' : ''}
          {badOrder ? '學長姐級別未早於學弟妹。' : ''}核准時資料庫會拒絕。
        </p>
      ) : null}
      <p className="mt-3 whitespace-pre-line">申請原因：{item.reason}</p>
      <ReviewerNote note={item.reviewerNote} />
    </ReviewCard>
  )
}

export default function ReviewCenterPage() {
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const kind: ReviewKind = isReviewKind(tabParam) ? tabParam : 'profile'
  const statusParam = params.get('status') as RequestStatus | null
  const status: RequestStatus = statusParam && statusParam in STATUS_LABEL ? statusParam : 'pending'

  const items = useQuery({
    queryKey: adminKeys.reviews(kind, status),
    queryFn: async (): Promise<
      (BindingReviewItem | ProfileReviewItem | RelationshipReviewItem)[]
    > => {
      if (kind === 'binding') return fetchBindingReviews(status)
      if (kind === 'profile') return fetchProfileReviews(status)
      return fetchRelationshipReviews(status)
    },
  })
  const accounts = useQuery({ queryKey: adminKeys.accounts(), queryFn: fetchAccounts })
  const families = useQuery({ queryKey: adminKeys.families(), queryFn: fetchAllFamilies })

  const memberIds = [
    ...new Set(
      (items.data ?? []).flatMap((i) =>
        i.kind === 'relationship'
          ? [
              i.seniorId,
              i.juniorId,
              ...(typeof i.currentData?.senior_id === 'string' ? [i.currentData.senior_id] : []),
              ...(typeof i.currentData?.junior_id === 'string' ? [i.currentData.junior_id] : []),
            ]
          : [i.memberId],
      ),
    ),
  ].sort()
  const members = useQuery({
    queryKey: [...adminKeys.all, 'review-members', memberIds],
    queryFn: () => fetchMembersByIdsAdmin(memberIds),
    enabled: items.isSuccess,
  })

  const lookups: Lookups = {
    accounts: new Map((accounts.data ?? []).map((a) => [a.user_id, a])),
    members: new Map((members.data ?? []).map((m) => [m.id, m])),
    familyName: (id) => (families.data ?? []).find((f) => f.id === id)?.name ?? '（未知家族）',
  }

  const update = (next: Record<string, string>) => {
    setParams(
      (current) => {
        const merged = new URLSearchParams(current)
        for (const [k, v] of Object.entries(next)) merged.set(k, v)
        return merged
      },
      { replace: true },
    )
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="審核中心"
        description="核准後會以單一交易更新正式資料、申請狀態與操作紀錄。"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={kind}
          onValueChange={(v) => {
            update({ tab: v })
          }}
        >
          <TabsList>
            {KINDS.map((k) => (
              <TabsTrigger key={k.value} value={k.value}>
                {k.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Select
          value={status}
          onValueChange={(v) => {
            update({ status: v })
          }}
        >
          <SelectTrigger className="w-36" aria-label="申請狀態">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(STATUS_LABEL) as RequestStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {items.isError ? (
        <ErrorState error={items.error} />
      ) : items.isPending || members.isPending || accounts.isPending ? (
        <ListSkeleton rows={3} />
      ) : items.data.length === 0 ? (
        <EmptyState title={`沒有「${STATUS_LABEL[status]}」的申請`} />
      ) : (
        <div className="grid gap-4">
          {items.data.map((item) =>
            item.kind === 'binding' ? (
              <BindingCard key={item.id} item={item} lookups={lookups} />
            ) : item.kind === 'profile' ? (
              <ProfileCard key={item.id} item={item} lookups={lookups} />
            ) : (
              <RelationshipCard key={item.id} item={item} lookups={lookups} />
            ),
          )}
        </div>
      )}
    </div>
  )
}
