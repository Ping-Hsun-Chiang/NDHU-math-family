import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { MemberPicker } from '@/components/common/MemberPicker'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  deleteRelationship,
  fetchAllFamilies,
  fetchFamilyRelationships,
  saveRelationship,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { relationshipProblem } from '@/features/portal/request-api'
import type { PublicMember } from '@/features/public/api'
import { toUserMessage } from '@/lib/errors'
import { formatYear } from '@/lib/format'

function AddRelationship({ familyId }: { familyId: string }) {
  const queryClient = useQueryClient()
  const [senior, setSenior] = useState<PublicMember | null>(null)
  const [junior, setJunior] = useState<PublicMember | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () => {
      if (!senior || !junior) throw new Error('missing')
      return saveRelationship({ seniorId: senior.id, juniorId: junior.id })
    },
    onSuccess: async () => {
      toast.success('已新增直屬關係')
      setSenior(null)
      setJunior(null)
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['public'] })
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">新增直屬關係</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!senior || !junior) {
              setError('請選擇學長姐與學弟妹')
              return
            }
            const problem = relationshipProblem(senior, junior)
            if (problem) {
              setError(problem)
              return
            }
            setError(null)
            mutation.mutate()
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="rel-senior">直屬學長姐</Label>
            <MemberPicker id="rel-senior" value={senior} onChange={setSenior} familyId={familyId} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rel-junior">直屬學弟妹</Label>
            <MemberPicker id="rel-junior" value={junior} onChange={setJunior} familyId={familyId} />
          </div>
          {error ? <p className="text-sm text-destructive md:col-span-2">{error}</p> : null}
          <Button type="submit" className="justify-self-start" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
            新增
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function RelationshipsAdminPage() {
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const families = useQuery({ queryKey: adminKeys.families(), queryFn: fetchAllFamilies })
  const familyId = params.get('family') ?? families.data?.[0]?.id ?? ''
  const [filter, setFilter] = useState('')
  const relationships = useQuery({
    queryKey: adminKeys.relationships(familyId),
    queryFn: () => fetchFamilyRelationships(familyId),
    enabled: Boolean(familyId),
  })
  const remove = useMutation({
    mutationFn: deleteRelationship,
    onSuccess: async () => {
      toast.success('已刪除直屬關係')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['public'] })
    },
    onError: (e) => toast.error(toUserMessage(e)),
  })

  const rows = (relationships.data ?? []).filter((r) => {
    const q = filter.trim()
    if (!q) return true
    return Boolean(r.senior?.name.includes(q)) || Boolean(r.junior?.name.includes(q))
  })

  return (
    <div className="grid gap-6">
      <PageHeader
        title="直屬關係管理"
        description="資料庫會拒絕跨家族、同級或晚級擔任學長姐、重複與循環的關係。"
      />
      <div className="flex flex-wrap gap-3">
        <Select
          value={familyId}
          onValueChange={(v) => {
            setParams({ family: v }, { replace: true })
          }}
        >
          <SelectTrigger className="w-48" aria-label="家族">
            <SelectValue placeholder="選擇家族" />
          </SelectTrigger>
          <SelectContent>
            {families.data?.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          className="w-full sm:w-56"
          placeholder="篩選姓名"
          aria-label="篩選姓名"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value)
          }}
        />
      </div>

      {familyId ? <AddRelationship key={familyId} familyId={familyId} /> : null}

      {relationships.isError ? (
        <ErrorState error={relationships.error} />
      ) : relationships.isPending ? (
        <ListSkeleton rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState title="沒有直屬關係" />
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>直屬學長姐</TableHead>
                <TableHead>直屬學弟妹</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    {r.senior ? `${r.senior.name}（${formatYear(r.senior.student_year)}）` : '—'}
                  </TableCell>
                  <TableCell>
                    {r.junior ? `${r.junior.name}（${formatYear(r.junior.student_year)}）` : '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      disabled={remove.isPending}
                      onClick={() => {
                        remove.mutate(r.id)
                      }}
                    >
                      <Trash2 />
                      刪除
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
