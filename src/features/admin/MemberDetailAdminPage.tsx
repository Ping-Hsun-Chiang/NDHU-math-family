import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRightLeft, Check, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import { MemberPicker } from '@/components/common/MemberPicker'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  deleteRelationship,
  type FamilyRow,
  fetchAllFamilies,
  fetchMemberById,
  fetchMemberLinks,
  type MemberLink,
  type MemberRow,
  moveMemberFamily,
  type MovePlan,
  saveMember,
  saveRelationship,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import type { PublicMember } from '@/features/public/api'
import { relationshipProblem } from '@/features/public/rules'
import { toUserMessage } from '@/lib/errors'
import { formatYear } from '@/lib/format'

function useRefresh() {
  const queryClient = useQueryClient()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminKeys.all })
    await queryClient.invalidateQueries({ queryKey: ['public'] })
  }
}

function asPublic(member: MemberRow, families: FamilyRow[]): PublicMember {
  return {
    id: member.id,
    name: member.name,
    studentYear: member.student_year,
    familyId: member.family_id,
    familyName: families.find((f) => f.id === member.family_id)?.name ?? '',
    createdAt: member.created_at,
  }
}

// ---------------------------------------------------------------------------
// Name and 級
// ---------------------------------------------------------------------------
function BasicInfo({ member }: { member: MemberRow }) {
  const refresh = useRefresh()
  const [name, setName] = useState(member.name)
  const [year, setYear] = useState(String(member.student_year))
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () =>
      saveMember(member.id, {
        name: name.trim(),
        student_year: Number(year),
        family_id: member.family_id,
      }),
    onSuccess: async () => {
      toast.success('已更新系友資料')
      await refresh()
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>姓名與級別</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault()
            const y = Number(year)
            if (!name.trim() || name.trim().length > 50) {
              setError('姓名需為 1 到 50 字')
              return
            }
            if (!Number.isInteger(y) || y < 1 || y > 200) {
              setError('級別需為 1 到 200 的整數（民國年，例如 112）')
              return
            }
            setError(null)
            mutation.mutate()
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="d-name">姓名</Label>
            <Input
              id="d-name"
              maxLength={50}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="d-year">級別（民國年）</Label>
            <Input
              id="d-year"
              inputMode="numeric"
              value={year}
              onChange={(e) => {
                setYear(e.target.value.replace(/\D/g, ''))
              }}
            />
          </div>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
            儲存
          </Button>
        </form>
        {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Family: the member and everyone below them move together
// ---------------------------------------------------------------------------
function MoveFamily({ member, families }: { member: MemberRow; families: FamilyRow[] }) {
  const refresh = useRefresh()
  const [target, setTarget] = useState('')
  const [plan, setPlan] = useState<MovePlan | null>(null)
  const [error, setError] = useState<string | null>(null)

  const preview = useMutation({
    mutationFn: () => moveMemberFamily(member.id, target, true),
    onSuccess: (result) => {
      setPlan(result)
      setError(null)
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })
  const apply = useMutation({
    mutationFn: () => moveMemberFamily(member.id, target, false),
    onSuccess: async (result) => {
      toast.success(`已將 ${String(result.moved.length)} 人搬到${result.family.name}`)
      setPlan(null)
      setTarget('')
      await refresh()
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  const current = families.find((f) => f.id === member.family_id)
  return (
    <Card>
      <CardHeader>
        <CardTitle>家族</CardTitle>
        <CardDescription>
          目前在 <span className="font-medium text-foreground">{current?.name ?? '—'}</span>
          。搬移家族時，<strong>此系友與其所有下屬</strong>
          （學弟妹、學弟妹的學弟妹⋯）會一起搬；他們與原家族學長姐的直屬關係會被移除。
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid min-w-48 gap-1.5">
            <Label htmlFor="d-family">搬到</Label>
            <Select
              value={target}
              onValueChange={(value) => {
                setTarget(value)
                setPlan(null)
                setError(null)
              }}
            >
              <SelectTrigger id="d-family" className="w-full">
                <SelectValue placeholder="選擇家族" />
              </SelectTrigger>
              <SelectContent>
                {families
                  .filter((f) => f.id !== member.family_id)
                  .map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            disabled={!target || preview.isPending}
            onClick={() => {
              preview.mutate()
            }}
          >
            {preview.isPending ? <Loader2 className="animate-spin" /> : null}
            預覽搬移
          </Button>
        </div>

        {plan ? (
          <div className="grid gap-3 rounded-md border bg-muted/40 p-4 text-sm">
            <p>
              以下 <strong>{plan.moved.length}</strong> 人會搬到
              <strong>{plan.family.name}</strong>：
            </p>
            <p className="leading-7">
              {plan.moved.map((m) => `${m.name}（${formatYear(m.student_year)}）`).join('、')}
            </p>
            {plan.removed.length > 0 ? (
              <>
                <p>
                  以下 <strong>{plan.removed.length}</strong>{' '}
                  筆直屬關係會被移除（學長姐留在原家族）：
                </p>
                <ul className="list-inside list-disc">
                  {plan.removed.map((r) => (
                    <li key={`${r.senior_id}-${r.junior_id}`}>
                      {r.senior_name}（{formatYear(r.senior_year)}）→ {r.junior_name}（
                      {formatYear(r.junior_year)}）
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>不會移除任何直屬關係。</p>
            )}
            <div>
              <Button
                disabled={apply.isPending}
                onClick={() => {
                  apply.mutate()
                }}
              >
                {apply.isPending ? <Loader2 className="animate-spin" /> : <ArrowRightLeft />}
                確認搬移
              </Button>
            </div>
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Direct seniors / juniors
// ---------------------------------------------------------------------------
const KIND_LABEL = { senior: '直屬學長姐', junior: '直屬學弟妹' } as const

/**
 * Chooses who should be the senior / junior: an existing member of the same
 * family, or a new member created on the spot. With `relationship` it replaces
 * that link (one update); otherwise it adds a new link.
 */
function LinkEditor({
  kind,
  me,
  excludeIds,
  relationship,
  onDone,
}: {
  kind: 'senior' | 'junior'
  me: PublicMember
  excludeIds: readonly string[]
  relationship?: MemberLink | undefined
  onDone: () => void
}) {
  const refresh = useRefresh()
  const [picked, setPicked] = useState<PublicMember | null>(null)
  const [newName, setNewName] = useState<string | null>(null)
  const [newYear, setNewYear] = useState(
    String(kind === 'senior' ? me.studentYear - 1 : me.studentYear + 1),
  )
  const [error, setError] = useState<string | null>(null)
  const pickerId = `d-${kind}-${relationship?.relationshipId ?? 'new'}`

  const link = (other: PublicMember) =>
    saveRelationship({
      id: relationship?.relationshipId,
      seniorId: kind === 'senior' ? other.id : me.id,
      juniorId: kind === 'senior' ? me.id : other.id,
    })

  const mutation = useMutation({
    mutationFn: async (target: { existing: PublicMember } | { name: string; year: number }) => {
      if ('existing' in target) {
        await link(target.existing)
        return target.existing.name
      }
      const id = await saveMember(undefined, {
        name: target.name,
        student_year: target.year,
        family_id: me.familyId,
      })
      await link({ ...me, id, name: target.name, studentYear: target.year })
      return target.name
    },
    onSuccess: async (name) => {
      toast.success(
        relationship
          ? `已將${KIND_LABEL[kind]}「${relationship.member.name}」改為「${name}」`
          : `已新增${KIND_LABEL[kind]}「${name}」`,
      )
      await refresh()
      onDone()
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  const check = (other: PublicMember) =>
    kind === 'senior' ? relationshipProblem(other, me) : relationshipProblem(me, other)

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (newName !== null) {
          const y = Number(newYear)
          if (!newName.trim() || newName.trim().length > 50) {
            setError('姓名需為 1 到 50 字')
            return
          }
          if (!Number.isInteger(y) || y < 1 || y > 200) {
            setError('級別需為 1 到 200 的整數（民國年，例如 112）')
            return
          }
          const problem = check({ ...me, id: 'new', name: newName.trim(), studentYear: y })
          if (problem) {
            setError(problem)
            return
          }
          setError(null)
          mutation.mutate({ name: newName.trim(), year: y })
          return
        }
        if (!picked) {
          setError('請輸入姓名，從結果中選擇，或新增為新系友')
          return
        }
        const problem = check(picked)
        if (problem) {
          setError(problem)
          return
        }
        setError(null)
        mutation.mutate({ existing: picked })
      }}
    >
      <Label htmlFor={pickerId}>
        {relationship
          ? `把「${relationship.member.name}」改成`
          : `新增${KIND_LABEL[kind]}（同家族）`}
      </Label>
      {newName === null ? (
        <MemberPicker
          id={pickerId}
          value={picked}
          onChange={setPicked}
          familyId={me.familyId}
          excludeIds={excludeIds}
          onCreate={(name) => {
            setPicked(null)
            setNewName(name)
          }}
        />
      ) : (
        <div className="grid gap-2 rounded-md border bg-muted/40 p-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
          <div className="grid gap-1.5">
            <Label htmlFor={`${pickerId}-name`}>新系友姓名</Label>
            <Input
              id={`${pickerId}-name`}
              maxLength={50}
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value)
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${pickerId}-year`}>級別</Label>
            <Input
              id={`${pickerId}-year`}
              inputMode="numeric"
              value={newYear}
              onChange={(e) => {
                setNewYear(e.target.value.replace(/\D/g, ''))
              }}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setNewName(null)
            }}
          >
            改為搜尋既有系友
          </Button>
          <p className="text-xs text-muted-foreground sm:col-span-3">
            會在{me.familyName}新增這位系友，並設為{KIND_LABEL[kind]}。
          </p>
        </div>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <Loader2 className="animate-spin" />
          ) : relationship ? (
            <Check />
          ) : (
            <Plus />
          )}
          {relationship ? '確認修改' : '新增'}
        </Button>
        {relationship ? (
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            取消
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </form>
  )
}

function LinkList({
  kind,
  me,
  links,
}: {
  kind: 'senior' | 'junior'
  me: PublicMember
  links: MemberLink[]
}) {
  const refresh = useRefresh()
  const [editing, setEditing] = useState<string | null>(null)
  const [addKey, setAddKey] = useState(0)
  const title = KIND_LABEL[kind]
  const linkedIds = links.map((l) => l.member.id)

  const remove = useMutation({
    mutationFn: deleteRelationship,
    onSuccess: async () => {
      toast.success('已移除直屬關係')
      await refresh()
    },
    onError: (e) => {
      toast.error(toUserMessage(e))
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          有人回報「{me.name}的{kind === 'senior' ? '上' : '下'}直屬應該是某某」時，按「修改」換人；
          若只是此人姓名打錯，點他的名字到他的編輯頁改姓名。
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {links.length === 0 ? (
          <p className="text-sm text-muted-foreground">尚無{title}。</p>
        ) : (
          <ul className="grid gap-2">
            {links.map((l) => (
              <li key={l.relationshipId} className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link to={`/admin/members/${l.member.id}`} className="hover:underline">
                    {l.member.name}
                    <span className="ml-2 text-sm text-muted-foreground">
                      {formatYear(l.member.student_year)}
                    </span>
                  </Link>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`修改${title}${l.member.name}`}
                      onClick={() => {
                        setEditing(editing === l.relationshipId ? null : l.relationshipId)
                      }}
                    >
                      <Pencil />
                      修改
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      aria-label={`移除與${l.member.name}的直屬關係`}
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`確定要移除與「${l.member.name}」的直屬關係嗎？`)) {
                          remove.mutate(l.relationshipId)
                        }
                      }}
                    >
                      <Trash2 />
                      移除
                    </Button>
                  </div>
                </div>
                {editing === l.relationshipId ? (
                  <div className="rounded-md border p-3">
                    <LinkEditor
                      kind={kind}
                      me={me}
                      excludeIds={[me.id, ...linkedIds]}
                      relationship={l}
                      onDone={() => {
                        setEditing(null)
                      }}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <LinkEditor
          key={addKey}
          kind={kind}
          me={me}
          excludeIds={[me.id, ...linkedIds]}
          onDone={() => {
            setAddKey((k) => k + 1)
          }}
        />
      </CardContent>
    </Card>
  )
}

export default function MemberDetailAdminPage() {
  const { memberId = '' } = useParams()
  const member = useQuery({
    queryKey: adminKeys.member(memberId),
    queryFn: () => fetchMemberById(memberId),
  })
  const families = useQuery({ queryKey: adminKeys.families(), queryFn: fetchAllFamilies })
  const links = useQuery({
    queryKey: adminKeys.memberLinks(memberId),
    queryFn: () => fetchMemberLinks(memberId),
  })

  const back = (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/feedback">
          <ArrowLeft />
          回到留言
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/members">系友列表</Link>
      </Button>
    </div>
  )

  const error = member.error ?? families.error ?? links.error
  if (error) return <ErrorState error={error} />
  if (member.isPending || !families.data || !links.data) return <ListSkeleton rows={4} />
  if (!member.data) {
    return (
      <div className="grid gap-4">
        {back}
        <EmptyState title="找不到這位系友" />
      </div>
    )
  }

  const me = asPublic(member.data, families.data)
  return (
    <div className="grid gap-6">
      {back}
      <PageHeader
        title={`編輯：${member.data.name}`}
        description={`${formatYear(member.data.student_year)}・${me.familyName}`}
      />
      <BasicInfo key={`${member.data.id}-${member.data.updated_at}`} member={member.data} />
      <MoveFamily key={member.data.family_id} member={member.data} families={families.data} />
      <div className="grid gap-6 lg:grid-cols-2">
        <LinkList kind="senior" me={me} links={links.data.seniors} />
        <LinkList kind="junior" me={me} links={links.data.juniors} />
      </div>
    </div>
  )
}
