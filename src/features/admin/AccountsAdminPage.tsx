import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link2, Loader2, Unlink } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { MemberPicker } from '@/components/common/MemberPicker'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  type AccountRow,
  bindAccount,
  fetchAccounts,
  unbindAccount,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import type { PublicMember } from '@/features/public/api'
import { toUserMessage } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'

function BindDialog({ account, onClose }: { account: AccountRow; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [member, setMember] = useState<PublicMember | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () => {
      if (!member) throw new Error('missing')
      return bindAccount(member.id, account.user_id)
    },
    onSuccess: async () => {
      toast.success('已完成綁定，帳號成為已驗證系友')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      onClose()
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>綁定系友資料</DialogTitle>
          <DialogDescription>
            帳號：{account.email}。請確認身分後再綁定；一個帳號只能綁定一位系友。
          </DialogDescription>
        </DialogHeader>
        <MemberPicker id="bind-member" value={member} onChange={setMember} />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button
            disabled={!member || mutation.isPending}
            onClick={() => {
              mutation.mutate()
            }}
          >
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Link2 />}
            綁定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function AccountsAdminPage() {
  const queryClient = useQueryClient()
  const accounts = useQuery({ queryKey: adminKeys.accounts(), queryFn: fetchAccounts })
  const [filter, setFilter] = useState('')
  const [binding, setBinding] = useState<AccountRow | null>(null)
  const unbind = useMutation({
    mutationFn: unbindAccount,
    onSuccess: async () => {
      toast.success('已解除綁定')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
    },
    onError: (e) => toast.error(toUserMessage(e)),
  })

  const rows = (accounts.data ?? []).filter((a) => {
    const q = filter.trim().toLowerCase()
    return !q || (a.email ?? '').toLowerCase().includes(q) || (a.member_name ?? '').includes(q)
  })

  return (
    <div className="grid gap-6">
      <PageHeader
        title="帳號綁定管理"
        description="一般使用者註冊後需由管理員確認身分並綁定系友資料，才會成為已驗證系友。身分認領申請請到「審核中心」處理。"
      />
      <Input
        className="w-full sm:w-72"
        placeholder="搜尋信箱或系友姓名"
        aria-label="搜尋帳號"
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value)
        }}
      />
      {accounts.isError ? (
        <ErrorState error={accounts.error} />
      ) : accounts.isPending ? (
        <ListSkeleton rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState title="沒有帳號" />
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>信箱</TableHead>
                <TableHead>身分</TableHead>
                <TableHead>綁定系友</TableHead>
                <TableHead>註冊時間</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.user_id}>
                  <TableCell className="break-all">
                    {a.email}
                    {a.email_confirmed_at ? null : (
                      <Badge variant="outline" className="ml-2">
                        信箱未驗證
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {a.role === 'super_admin' ? (
                      <Badge>最高管理員</Badge>
                    ) : a.role === 'verified_member' ? (
                      <Badge variant="secondary">已驗證系友</Badge>
                    ) : (
                      <Badge variant="outline">未驗證</Badge>
                    )}
                  </TableCell>
                  <TableCell>{a.member_name ?? '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(a.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    {a.member_id ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        disabled={unbind.isPending}
                        onClick={() => {
                          if (a.member_id) unbind.mutate(a.member_id)
                        }}
                      >
                        <Unlink />
                        解除綁定
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!a.email_confirmed_at}
                        onClick={() => {
                          setBinding(a)
                        }}
                      >
                        <Link2 />
                        綁定
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {binding ? (
        <BindDialog
          account={binding}
          onClose={() => {
            setBinding(null)
          }}
        />
      ) : null}
    </div>
  )
}
