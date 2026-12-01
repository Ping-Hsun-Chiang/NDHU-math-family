import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Textarea } from '@/components/ui/textarea'
import {
  type FamilyRow,
  fetchPrivateInfo,
  type MemberRow,
  saveMember,
  savePrivateInfo,
} from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { toUserMessage } from '@/lib/errors'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  member: MemberRow | null
  families: FamilyRow[]
}

const nullable = (value: string) => value.trim() || null

function EditorForm({
  member,
  families,
  onDone,
}: Omit<Props, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const queryClient = useQueryClient()
  const privateInfo = useQuery({
    queryKey: adminKeys.privateInfo(member?.id ?? 'new'),
    queryFn: () => (member ? fetchPrivateInfo(member.id) : null),
  })
  const [name, setName] = useState(member?.name ?? '')
  const [year, setYear] = useState(member ? String(member.student_year) : '')
  const [familyId, setFamilyId] = useState(member?.family_id ?? families[0]?.id ?? '')
  const [introduction, setIntroduction] = useState(member?.introduction ?? '')
  const [showPhoto, setShowPhoto] = useState(member?.show_photo ?? false)
  const [showIntroduction, setShowIntroduction] = useState(member?.show_introduction ?? false)
  const [isActive, setIsActive] = useState(member?.is_active ?? true)
  const [privateEdits, setPrivateEdits] = useState<{
    studentNumber?: string
    contactEmail?: string
    adminNote?: string
  }>({})
  const [error, setError] = useState<string | null>(null)

  const studentNumber = privateEdits.studentNumber ?? privateInfo.data?.student_number ?? ''
  const contactEmail = privateEdits.contactEmail ?? privateInfo.data?.contact_email ?? ''
  const adminNote = privateEdits.adminNote ?? privateInfo.data?.admin_note ?? ''

  const mutation = useMutation({
    mutationFn: async () => {
      const id = await saveMember(member?.id, {
        name: name.trim(),
        student_year: Number(year),
        family_id: familyId,
        introduction: nullable(introduction),
        show_photo: showPhoto,
        show_introduction: showIntroduction,
        is_active: isActive,
      })
      await savePrivateInfo(id, {
        student_number: nullable(studentNumber),
        contact_email: nullable(contactEmail),
        admin_note: nullable(adminNote),
      })
    },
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
          setError('級別需為 1 到 200 的整數')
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
      <div className="grid gap-1.5">
        <Label htmlFor="m-intro">個人介紹</Label>
        <Textarea
          id="m-intro"
          rows={3}
          maxLength={2000}
          value={introduction}
          onChange={(e) => {
            setIntroduction(e.target.value)
          }}
        />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <Checkbox
            checked={isActive}
            onCheckedChange={(v) => {
              setIsActive(v === true)
            }}
          />
          有效（停用後不會出現在公開頁面）
        </label>
        <label className="flex items-center gap-2">
          <Checkbox
            checked={showPhoto}
            onCheckedChange={(v) => {
              setShowPhoto(v === true)
            }}
          />
          公開照片
        </label>
        <label className="flex items-center gap-2">
          <Checkbox
            checked={showIntroduction}
            onCheckedChange={(v) => {
              setShowIntroduction(v === true)
            }}
          />
          公開介紹
        </label>
      </div>

      <fieldset className="grid gap-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">內部資料（僅管理員可見，永不公開）</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="m-sn">學號</Label>
            <Input
              id="m-sn"
              maxLength={30}
              value={studentNumber}
              onChange={(e) => {
                setPrivateEdits((p) => ({ ...p, studentNumber: e.target.value }))
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="m-email">聯絡信箱</Label>
            <Input
              id="m-email"
              type="email"
              maxLength={320}
              value={contactEmail}
              onChange={(e) => {
                setPrivateEdits((p) => ({ ...p, contactEmail: e.target.value }))
              }}
            />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="m-note">管理備註</Label>
          <Textarea
            id="m-note"
            rows={2}
            maxLength={2000}
            value={adminNote}
            onChange={(e) => {
              setPrivateEdits((p) => ({ ...p, adminNote: e.target.value }))
            }}
          />
        </div>
      </fieldset>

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
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{member ? `編輯：${member.name}` : '新增系友'}</DialogTitle>
          <DialogDescription>
            直屬關係可以留白，之後再到「直屬關係」頁面建立。變更家族或級別時，資料庫會檢查既有直屬關係。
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
