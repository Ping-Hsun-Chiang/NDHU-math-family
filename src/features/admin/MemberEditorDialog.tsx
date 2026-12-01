import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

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
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { type FamilyRow, type MemberRow, saveMember } from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { toUserMessage } from '@/lib/errors'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  member: MemberRow | null
  families: FamilyRow[]
}

function EditorForm({
  member,
  families,
  onDone,
}: Omit<Props, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(member?.name ?? '')
  const [year, setYear] = useState(member ? String(member.student_year) : '')
  const [familyId, setFamilyId] = useState(member?.family_id ?? families[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: () =>
      saveMember(member?.id, {
        name: name.trim(),
        student_year: Number(year),
        family_id: familyId,
      }),
    onSuccess: async () => {
      toast.success(member ? '已更新系友資料' : '已新增系友')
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
        if (!familyId) {
          setError('請選擇家族')
          return
        }
        setError(null)
        mutation.mutate()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="m-name">姓名</Label>
          <Input
            id="m-name"
            maxLength={50}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="m-year">級別（民國年）</Label>
          <Input
            id="m-year"
            inputMode="numeric"
            value={year}
            onChange={(e) => {
              setYear(e.target.value.replace(/\D/g, ''))
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="m-family">家族</Label>
          <Select value={familyId} onValueChange={setFamilyId}>
            <SelectTrigger id="m-family" className="w-full">
              <SelectValue placeholder="選擇家族" />
            </SelectTrigger>
            <SelectContent>
              {families.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                  {f.is_active ? '' : '（停用）'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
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

export function MemberEditorDialog({ open, onOpenChange, member, families }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{member ? `編輯：${member.name}` : '新增系友'}</DialogTitle>
          <DialogDescription>
            直屬關係可以留白，之後再到「直屬關係」頁面建立。變更家族或級別時，系統會檢查既有直屬關係。
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <EditorForm
            key={member?.id ?? 'new'}
            member={member}
            families={families}
            onDone={() => {
              onOpenChange(false)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
