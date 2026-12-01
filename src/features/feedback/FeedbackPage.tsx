import { useMutation, useQuery } from '@tanstack/react-query'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { MemberPicker } from '@/components/common/MemberPicker'
import { PageContainer, PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { submitFeedback } from '@/features/feedback/api'
import { fetchMember, type PublicMember } from '@/features/public/api'
import { toUserMessage } from '@/lib/errors'

function FeedbackForm({ initialMember }: { initialMember: PublicMember | null }) {
  const [member, setMember] = useState<PublicMember | null>(initialMember)
  const [senderName, setSenderName] = useState('')
  const [contact, setContact] = useState('')
  const [message, setMessage] = useState('')
  // Hidden from people; bots that fill every field are silently ignored.
  const [website, setWebsite] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const mutation = useMutation({
    mutationFn: () =>
      website
        ? Promise.resolve()
        : submitFeedback({ senderName, contact, memberId: member?.id ?? null, message }),
    onSuccess: () => {
      setSent(true)
    },
    onError: (e) => {
      setError(toUserMessage(e, '送出失敗，請稍後再試。'))
    },
  })

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <CheckCircle2 className="size-10 text-emerald-600" aria-hidden="true" />
        <p className="text-lg font-medium">已收到你的留言，謝謝！</p>
        <p className="text-sm text-muted-foreground">管理員確認後會更新族譜資料。</p>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link to="/">回到首頁</Link>
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setSent(false)
              setMessage('')
              mutation.reset()
            }}
          >
            再留一則
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (!message.trim()) {
          setError('請填寫留言內容')
          return
        }
        setError(null)
        mutation.mutate()
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="fb-member">相關的系友（選填）</Label>
        <MemberPicker id="fb-member" value={member} onChange={setMember} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="fb-message">留言內容</Label>
        <Textarea
          id="fb-message"
          rows={6}
          maxLength={2000}
          placeholder="例如：王小明應該是 112 級；他的直屬學長是陳大文（110 級）。"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value)
          }}
        />
        <p className="text-xs text-muted-foreground">{message.length} / 2000</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="fb-name">你的稱呼（選填）</Label>
          <Input
            id="fb-name"
            maxLength={50}
            value={senderName}
            onChange={(e) => {
              setSenderName(e.target.value)
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="fb-contact">聯絡方式（選填）</Label>
          <Input
            id="fb-contact"
            maxLength={200}
            placeholder="Email 或其他方便聯絡的方式"
            value={contact}
            onChange={(e) => {
              setContact(e.target.value)
            }}
          />
        </div>
      </div>

      <div className="hidden" aria-hidden="true">
        <label>
          Website
          <input
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => {
              setWebsite(e.target.value)
            }}
          />
        </label>
      </div>

      <p className="text-xs text-muted-foreground">
        留言只有管理員看得到，不會公開；聯絡方式只用於確認資料。
      </p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="justify-self-start" disabled={mutation.isPending}>
        {mutation.isPending ? <Loader2 className="animate-spin" /> : <Send />}
        送出留言
      </Button>
    </form>
  )
}

export default function FeedbackPage() {
  const [params] = useSearchParams()
  const memberId = params.get('member')
  const member = useQuery({
    queryKey: ['public', 'member', memberId],
    queryFn: () => (memberId ? fetchMember(memberId) : null),
  })

  return (
    <PageContainer>
      <PageHeader
        title="資料更正 / 留言"
        description="發現姓名、級別、家族或直屬關係有誤，或有資料想補充，請在這裡告訴管理員。"
      />
      <Card className="mt-8 max-w-2xl">
        <CardContent>
          {member.isPending ? null : (
            <FeedbackForm key={memberId ?? 'none'} initialMember={member.data ?? null} />
          )}
        </CardContent>
      </Card>
    </PageContainer>
  )
}
