import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImageUp, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import type { MyAccount, MyMember } from '@/features/auth/api'
import { memberRequestsKey } from '@/features/portal/keys'
import { buildProposal, type FormState } from '@/features/portal/profile-proposal'
import {
  type MemberChangeRequest,
  reviseMemberChangeRequest,
  signPhoto,
  submitMemberChangeRequest,
  uploadPhoto,
  validatePhoto,
} from '@/features/portal/request-api'
import { useFamilies } from '@/features/public/queries'
import { toUserMessage } from '@/lib/errors'

function initialState(member: MyMember, revising?: MemberChangeRequest): FormState {
  const p = revising?.proposedData ?? {}
  const str = (key: string, fallback: string) => {
    const value = p[key]
    return typeof value === 'string' ? value : fallback
  }
  return {
    name: str('name', member.name),
    studentYear: String(typeof p.student_year === 'number' ? p.student_year : member.student_year),
    familyId: str('family_id', member.family_id),
    introduction:
      'introduction' in p ? ((p.introduction as string | null) ?? '') : (member.introduction ?? ''),
    showPhoto: typeof p.show_photo === 'boolean' ? p.show_photo : member.show_photo,
    showIntroduction:
      typeof p.show_introduction === 'boolean' ? p.show_introduction : member.show_introduction,
    photoPath: 'photo_url' in p ? (p.photo_url as string | null) : member.photo_url,
  }
}

export function ProfileRequestForm({
  account,
  revising,
  onDone,
}: {
  account: MyAccount & { member: MyMember }
  revising?: MemberChangeRequest | undefined
  onDone?: () => void
}) {
  const member = account.member
  const families = useFamilies()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<FormState>(() => initialState(member, revising))
  const [reason, setReason] = useState(revising?.reason ?? '')
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  const preview = useQuery({
    queryKey: ['photo-preview', form.photoPath],
    queryFn: () => (form.photoPath ? signPhoto(form.photoPath) : null),
    enabled: Boolean(form.photoPath),
  })

  const proposal = buildProposal(member, form)
  const hasChanges = Object.keys(proposal).length > 0

  const mutation = useMutation({
    mutationFn: async () => {
      if (revising) await reviseMemberChangeRequest(revising.id, proposal, reason.trim())
      else await submitMemberChangeRequest(proposal, reason.trim())
    },
    onSuccess: async () => {
      toast.success(revising ? '已重新送出申請' : '已送出申請，請等待管理員審核')
      await queryClient.invalidateQueries({ queryKey: memberRequestsKey })
      onDone?.()
    },
    onError: (e) => {
      setError(toUserMessage(e))
    },
  })

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handlePhoto(file: File | undefined) {
    if (!file) return
    const problem = validatePhoto(file)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setUploading(true)
    try {
      const path = await uploadPhoto(account.user_id, file)
      set('photoPath', path)
      set('showPhoto', true)
      toast.success('照片已上傳，送出申請並經審核通過後才會公開')
    } catch (e) {
      setError(toUserMessage(e, '照片上傳失敗，請稍後再試'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        const year = Number(form.studentYear)
        if (!form.name.trim() || form.name.trim().length > 50) {
          setError('姓名需為 1 到 50 字')
          return
        }
        if (!Number.isInteger(year) || year < 1 || year > 200) {
          setError('級別需為 1 到 200 的整數（民國年，例如 112）')
          return
        }
        if (!hasChanges) {
          setError('請至少修改一項資料')
          return
        }
        if (!reason.trim()) {
          setError('請填寫申請原因')
          return
        }
        setError(null)
        mutation.mutate()
      }}
    >
      {revising?.reviewerNote ? (
        <Alert>
          <AlertTitle>管理員的補件說明</AlertTitle>
          <AlertDescription>{revising.reviewerNote}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="req-name">姓名</Label>
          <Input
            id="req-name"
            maxLength={50}
            value={form.name}
            onChange={(e) => {
              set('name', e.target.value)
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="req-year">級別（民國年）</Label>
          <Input
            id="req-year"
            inputMode="numeric"
            value={form.studentYear}
            onChange={(e) => {
              set('studentYear', e.target.value.replace(/\D/g, ''))
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="req-family">家族</Label>
          <Select
            value={form.familyId}
            onValueChange={(v) => {
              set('familyId', v)
            }}
          >
            <SelectTrigger id="req-family" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {families.data?.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-2">
        <Label>個人照片</Label>
        <div className="flex flex-wrap items-center gap-4">
          <MemberAvatar
            name={form.name || member.name}
            src={preview.data ?? undefined}
            className="size-20"
          />
          <div className="grid gap-2">
            <Button asChild variant="outline" size="sm" disabled={uploading}>
              <label className="cursor-pointer">
                {uploading ? <Loader2 className="animate-spin" /> : <ImageUp />}
                上傳新照片
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    void handlePhoto(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            </Button>
            {form.photoPath ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  set('photoPath', null)
                }}
              >
                移除照片
              </Button>
            ) : null}
            <p className="text-xs text-muted-foreground">JPEG / PNG / WebP，2 MB 以內。</p>
          </div>
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="req-intro">個人介紹</Label>
        <Textarea
          id="req-intro"
          rows={4}
          maxLength={2000}
          value={form.introduction}
          onChange={(e) => {
            set('introduction', e.target.value)
          }}
        />
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">公開設定</legend>
        <p className="text-xs text-muted-foreground">
          姓名、級別、家族與直屬關係一律公開；照片與個人介紹可選擇是否公開。
        </p>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={form.showPhoto}
            onCheckedChange={(v) => {
              set('showPhoto', v === true)
            }}
          />
          公開個人照片
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={form.showIntroduction}
            onCheckedChange={(v) => {
              set('showIntroduction', v === true)
            }}
          />
          公開個人介紹
        </label>
      </fieldset>

      <div className="grid gap-1.5">
        <Label htmlFor="req-reason">申請原因</Label>
        <Textarea
          id="req-reason"
          rows={3}
          maxLength={1000}
          placeholder="請說明修改原因，協助管理員審核"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
          }}
        />
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={mutation.isPending || uploading || !hasChanges}>
          {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
          {revising ? '重新送出申請' : '送出修改申請'}
        </Button>
        {!hasChanges ? (
          <span className="text-sm text-muted-foreground">尚未修改任何資料</span>
        ) : (
          <span className="text-sm text-muted-foreground">
            將申請修改 {Object.keys(proposal).length} 個欄位
          </span>
        )}
      </div>
    </form>
  )
}
