import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
  type AdminMemberQuery,
  fetchAdminMembers,
  fetchAllFamilies,
  type MemberRow,
  deleteMember,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { MemberEditorDialog } from '@/features/admin/MemberEditorDialog'
import { toUserMessage } from '@/lib/errors'
import { formatNumber, formatYear } from '@/lib/format'

const ALL = 'all'
const PAGE_SIZE = 50
export default function MembersAdminPage() {
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const familyId = params.get('family')
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [editing, setEditing] = useState<MemberRow | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const query: AdminMemberQuery = { search, familyId, page, pageSize: PAGE_SIZE }
  const members = useQuery({
    queryKey: adminKeys.members(query),
    queryFn: () => fetchAdminMembers(query),
  })
  const families = useQuery({ queryKey: adminKeys.families(), queryFn: fetchAllFamilies })
  const familyName = (id: string) => families.data?.find((f) => f.id === id)?.name ?? '—'

  const remove = useMutation({
    mutationFn: deleteMember,
    onSuccess: async () => {
      toast.success('已刪除系友與其直屬關係')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['public'] })
    },
    onError: (e) => toast.error(toUserMessage(e)),
  })

  const setParam = (key: string, value: string | null) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === null) next.delete(key)
        else next.set(key, value)
        if (key !== 'page') next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  const total = members.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="grid gap-6">
      <PageHeader
        title="人員管理"
        description="新增、修改或刪除系友。刪除系友會一併刪除其直屬關係。"
        actions={
          <Button
            onClick={() => {
              setEditing(null)
              setDialogOpen(true)
            }}
            disabled={!families.data?.length}
          >
            <Plus />
            新增系友
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3">
        <Input
          className="w-full sm:w-56"
          placeholder="搜尋姓名"
          aria-label="搜尋姓名"
          value={search}
          maxLength={50}
          onChange={(e) => {
            setSearch(e.target.value)
            setParam('page', null)
          }}
        />
        <Select
          value={familyId ?? ALL}
          onValueChange={(v) => {
            setParam('family', v === ALL ? null : v)
          }}
        >
          <SelectTrigger className="w-44" aria-label="家族">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>全部家族</SelectItem>
            {families.data?.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {members.isError ? (
        <ErrorState error={members.error} />
      ) : members.isPending ? (
        <ListSkeleton rows={6} />
      ) : members.data.rows.length === 0 ? (
        <EmptyState title="沒有符合條件的系友" />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">共 {formatNumber(total)} 位</p>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>姓名</TableHead>
                  <TableHead>級別</TableHead>
                  <TableHead>家族</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.data.rows.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell>{formatYear(m.student_year)}</TableCell>
                    <TableCell>{familyName(m.family_id)}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditing(m)
                          setDialogOpen(true)
                        }}
                      >
                        <Pencil />
                        編輯
                      </Button>
                      <Button asChild variant="ghost" size="sm">
                        <Link to={`/admin/members/${m.id}`}>
                          <ArrowRightLeft />
                          家族與直屬
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm(`確定要刪除「${m.name}」與其所有直屬關係嗎？`)) {
                            remove.mutate(m.id)
                          }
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
          <nav aria-label="分頁" className="flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                setParam('page', String(page - 1))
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
                setParam('page', String(page + 1))
              }}
            >
              下一頁
              <ChevronRight />
            </Button>
          </nav>
        </>
      )}

      <MemberEditorDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        member={editing}
        families={families.data ?? []}
      />
    </div>
  )
}
