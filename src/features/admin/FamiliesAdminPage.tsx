import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  deleteFamily,
  type FamilyRow,
  fetchAllFamilies,
  saveFamily,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { toUserMessage } from '@/lib/errors'

function FamilyForm({ family, onDone }: { family: FamilyRow | null; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(family?.name ?? '')
  const [description, setDescription] = useState(family?.description ?? '')
  const [isActive, setIsActive] = useState(family?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () =>
      saveFamily({
        id: family?.id,
        name: name.trim(),
        description: description.trim() || null,
        is_active: isActive,
      }),
    onSuccess: async () => {
      toast.success(family ? '已更新家族' : '已新增家族')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['public'] })
      onDone()
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim() || name.trim().length > 50) {
          setError('家族名稱需為 1 到 50 字')
          return
        }
        setError(null)
        mutation.mutate()
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="f-name">家族名稱</Label>
        <Input
          id="f-name"
          maxLength={50}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
          }}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="f-desc">家族介紹</Label>
        <Textarea
          id="f-desc"
          rows={4}
          maxLength={2000}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value)
          }}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={isActive}
          onCheckedChange={(v) => {
            setIsActive(v === true)
          }}
        />
        啟用（停用後不會出現在公開頁面，成員與關係會保留）
      </label>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <DialogFooter>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
          儲存
        </Button>
      </DialogFooter>
    </form>
  )
}

export default function FamiliesAdminPage() {
  const queryClient = useQueryClient()
  const families = useQuery({ queryKey: adminKeys.families(), queryFn: fetchAllFamilies })
  const [editing, setEditing] = useState<FamilyRow | null>(null)
  const [open, setOpen] = useState(false)

  const remove = useMutation({
    mutationFn: deleteFamily,
    onSuccess: async () => {
      toast.success('已刪除家族')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['public'] })
    },
    onError: (e) => {
      const message = toUserMessage(e)
      toast.error(
        message === '關聯的資料不存在。' || message.includes('關聯')
          ? '此家族仍有成員，無法刪除；請先移轉成員或改為停用。'
          : message,
      )
    },
  })

  return (
    <div className="grid gap-6">
      <PageHeader
        title="家族管理"
        description="有成員的家族無法刪除，請改為停用。"
        actions={
          <Button
            onClick={() => {
              setEditing(null)
              setOpen(true)
            }}
          >
            <Plus />
            新增家族
          </Button>
        }
      />
      {families.isError ? (
        <ErrorState error={families.error} />
      ) : families.isPending ? (
        <ListSkeleton rows={3} />
      ) : families.data.length === 0 ? (
        <EmptyState title="還沒有家族" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {families.data.map((f) => (
            <Card key={f.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {f.name}
                  {f.is_active ? null : <Badge variant="outline">停用</Badge>}
                </CardTitle>
                <CardDescription className="line-clamp-3">
                  {f.description ?? '尚無介紹'}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(f)
                    setOpen(true)
                  }}
                >
                  <Pencil />
                  編輯
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  disabled={remove.isPending}
                  onClick={() => {
                    remove.mutate(f.id)
                  }}
                >
                  <Trash2 />
                  刪除
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `編輯：${editing.name}` : '新增家族'}</DialogTitle>
          </DialogHeader>
          {open ? (
            <FamilyForm
              key={editing?.id ?? 'new'}
              family={editing}
              onDone={() => {
                setOpen(false)
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
