import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Pencil } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { type FamilyRow, fetchAllFamilies, updateFamily } from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { toUserMessage } from '@/lib/errors'

function FamilyForm({ family, onDone }: { family: FamilyRow; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(family.name)
  const [description, setDescription] = useState(family.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () =>
      updateFamily({ id: family.id, name: name.trim(), description: description.trim() || null }),
    onSuccess: async () => {
      toast.success('已更新家族')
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
        <Label htmlFor="f-desc">家族介紹（選填）</Label>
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
  const families = useQuery({ queryKey: adminKeys.families(), queryFn: fetchAllFamilies })
  const [editing, setEditing] = useState<FamilyRow | null>(null)

  return (
    <div className="grid gap-6">
      <PageHeader
        title="家族管理"
        description="系上固定 13 個家族，編號不能更改；可以修改家族名稱與介紹。"
      />
      {families.isError ? (
        <ErrorState error={families.error} />
      ) : families.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {families.data.map((f) => (
            <Card key={f.id}>
              <CardHeader>
                <CardTitle>
                  <span className="mr-2 text-muted-foreground">{f.position}.</span>
                  {f.name}
                </CardTitle>
                <CardDescription className="line-clamp-3">
                  {f.description ?? '尚無介紹'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(f)
                  }}
                >
                  <Pencil />
                  編輯
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>編輯第 {editing?.position} 家</DialogTitle>
          </DialogHeader>
          {editing ? (
            <FamilyForm
              key={editing.id}
              family={editing}
              onDone={() => {
                setEditing(null)
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
