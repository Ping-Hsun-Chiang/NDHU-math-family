import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { MemberPicker } from '@/components/common/MemberPicker'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { MyMember } from '@/features/auth/api'
import { relationshipRequestsKey } from '@/features/portal/keys'
import {
  type RelationshipChangeRequest,
  relationshipProblem,
  reviseRelationshipChangeRequest,
  submitRelationshipChangeRequest,
} from '@/features/portal/request-api'
import {
  fetchMember,
  fetchMemberEdges,
  fetchMemberRelations,
  type PublicMember,
} from '@/features/public/api'
import { toUserMessage } from '@/lib/errors'
import { formatYear } from '@/lib/format'

type Mode = 'add_senior' | 'add_junior' | 'update' | 'delete'

const MODE_LABEL: Record<Mode, string> = {
  add_senior: '新增我的直屬學長姐',
  add_junior: '新增我的直屬學弟妹',
  update: '修改既有直屬關係（更換對象）',
  delete: '刪除錯誤的直屬關係',
}

interface ExistingRelation {
  relationshipKey: string
  other: PublicMember
  /** Whether I am the senior in this relationship. */
  iAmSenior: boolean
}

export function RelationshipRequestForm({
  member,
  revising,
  onDone,
}: {
  member: MyMember
  revising?: RelationshipChangeRequest | undefined
  onDone?: () => void
}) {
  const queryClient = useQueryClient()
  const me = useQuery({
    queryKey: ['public', 'member', member.id],
    queryFn: () => fetchMember(member.id),
  })
  const relations = useQuery({
    queryKey: ['public', 'relations', member.id],
    queryFn: () => fetchMemberRelations(member.id),
  })
  const edges = useQuery({
    queryKey: ['public', 'edges', member.id],
    queryFn: () => fetchMemberEdges(member.id),
  })

  const initialMode: Mode = revising
    ? revising.requestType === 'add'
      ? revising.seniorId === member.id
        ? 'add_junior'
        : 'add_senior'
      : revising.requestType
    : 'add_senior'
  const [mode, setMode] = useState<Mode>(initialMode)
  const [other, setOther] = useState<PublicMember | null>(null)
  const [selectedRelation, setSelectedRelation] = useState<string>(revising?.relationshipId ?? '')
  const [reason, setReason] = useState(revising?.reason ?? '')
  const [error, setError] = useState<string | null>(null)

  const existing: ExistingRelation[] = (edges.data ?? []).flatMap((edge) => {
    const iAmSenior = edge.seniorId === member.id
    const otherId = iAmSenior ? edge.juniorId : edge.seniorId
    const person = [...(relations.data?.seniors ?? []), ...(relations.data?.juniors ?? [])].find(
      (p) => p.id === otherId,
    )
    return person ? [{ relationshipKey: edge.id, other: person, iAmSenior }] : []
  })
  const chosen = existing.find((r) => r.relationshipKey === selectedRelation)

  const mutation = useMutation({
    mutationFn: async (input: { seniorId: string | null; juniorId: string | null }) => {
      if (revising) {
        await reviseRelationshipChangeRequest({
          requestId: revising.id,
          ...input,
          reason: reason.trim(),
        })
        return
      }
      await submitRelationshipChangeRequest({
        type: mode === 'add_senior' || mode === 'add_junior' ? 'add' : mode,
        relationshipId: mode === 'update' || mode === 'delete' ? selectedRelation : null,
        ...input,
        reason: reason.trim(),
      })
    },
    onSuccess: async () => {
      toast.success(revising ? '已重新送出申請' : '已送出直屬關係申請，請等待管理員審核')
      setOther(null)
      setReason('')
      await queryClient.invalidateQueries({ queryKey: relationshipRequestsKey })
      onDone?.()
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  function submit() {
    const self = me.data
    if (!self) return
    if (!reason.trim()) {
      setError('請填寫申請原因')
      return
    }
    if (mode === 'delete') {
      if (!chosen && !revising) {
        setError('請選擇要刪除的直屬關係')
        return
      }
      setError(null)
      mutation.mutate({ seniorId: null, juniorId: null })
      return
    }
    if (!other) {
      setError('請選擇相關的系友')
      return
    }
    let senior: PublicMember
    let junior: PublicMember
    if (mode === 'add_senior') {
      senior = other
      junior = self
    } else if (mode === 'add_junior') {
      senior = self
      junior = other
    } else {
      if (!chosen && !revising) {
        setError('請選擇要修改的直屬關係')
        return
      }
      // Keep my role in the relationship and replace the other person.
      const iAmSenior = chosen ? chosen.iAmSenior : revising?.seniorId === member.id
      senior = iAmSenior ? self : other
      junior = iAmSenior ? other : self
    }
    const problem = relationshipProblem(senior, junior)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    mutation.mutate({ seniorId: senior.id, juniorId: junior.id })
  }

  const needsRelation = mode === 'update' || mode === 'delete'

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {revising?.reviewerNote ? (
        <Alert>
          <AlertTitle>管理員的補件說明</AlertTitle>
          <AlertDescription>{revising.reviewerNote}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-1.5">
        <Label htmlFor="rel-mode">申請項目</Label>
        <Select
          value={mode}
          disabled={Boolean(revising)}
          onValueChange={(v) => {
            setMode(v as Mode)
            setOther(null)
            setError(null)
          }}
        >
          <SelectTrigger id="rel-mode" className="w-full sm:w-80">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
              <SelectItem key={m} value={m}>
                {MODE_LABEL[m]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          只能申請與自己有關的直屬關係；雙方必須同家族，且學長姐的級別必須早於學弟妹。
        </p>
      </div>

      {needsRelation && !revising ? (
        <div className="grid gap-1.5">
          <Label htmlFor="rel-existing">既有直屬關係</Label>
          {existing.length === 0 ? (
            <p className="text-sm text-muted-foreground">你目前沒有已登錄的直屬關係。</p>
          ) : (
            <Select value={selectedRelation} onValueChange={setSelectedRelation}>
              <SelectTrigger id="rel-existing" className="w-full sm:w-80">
                <SelectValue placeholder="選擇一筆直屬關係" />
              </SelectTrigger>
              <SelectContent>
                {existing.map((r) => (
                  <SelectItem key={r.relationshipKey} value={r.relationshipKey}>
                    {r.iAmSenior ? '我的直屬學弟妹：' : '我的直屬學長姐：'}
                    {r.other.name}（{formatYear(r.other.studentYear)}）
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      ) : null}

      {mode !== 'delete' ? (
        <div className="grid gap-1.5">
          <Label htmlFor="rel-other">
            {mode === 'add_senior' ? '直屬學長姐' : mode === 'add_junior' ? '直屬學弟妹' : '更換為'}
          </Label>
          <MemberPicker
            id="rel-other"
            value={other}
            onChange={setOther}
            familyId={member.family_id}
            excludeIds={[member.id]}
            placeholder="輸入同家族系友姓名"
          />
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <Label htmlFor="rel-reason">申請原因</Label>
        <Textarea
          id="rel-reason"
          rows={3}
          maxLength={1000}
          placeholder="請說明原因，例如抽直屬的年份或其他可供查證的資訊"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
          }}
        />
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button
        type="submit"
        className="justify-self-start"
        disabled={mutation.isPending || !me.data}
      >
        {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
        {revising ? '重新送出申請' : '送出申請'}
      </Button>
    </form>
  )
}
