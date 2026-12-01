import { useMutation } from '@tanstack/react-query'
import { Loader2, Mail } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { z } from 'zod'

import { PageContainer } from '@/components/common/PageHeader'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sendLoginCode, verifyLoginCode } from '@/features/auth/api'
import { useSession } from '@/features/auth/auth-context'
import { safeNextPath } from '@/features/auth/redirect'

const emailSchema = z.email({ error: '請輸入有效的電子郵件地址' })
const codeSchema = z.string().regex(/^\d{6}$/, { error: '驗證碼為 6 位數字' })

function authErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (message.includes('signups not allowed') || message.includes('not found')) {
    return '此信箱不是管理員帳號。'
  }
  if (message.includes('rate limit') || message.includes('security purposes')) {
    return '寄送太頻繁，請稍候一分鐘再試。'
  }
  if (message.includes('expired') || message.includes('invalid')) {
    return '驗證碼錯誤或已過期，請重新取得。'
  }
  return '暫時無法完成操作，請稍後再試。'
}

export default function LoginPage() {
  const session = useSession()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [fieldError, setFieldError] = useState<string | null>(null)

  const send = useMutation({
    mutationFn: sendLoginCode,
    onSuccess: () => {
      setStep('code')
    },
  })
  const verify = useMutation({
    mutationFn: ({ address, token }: { address: string; token: string }) =>
      verifyLoginCode(address, token),
  })

  if (session) return <Navigate to={next} replace />

  return (
    <PageContainer>
      <Card className="mx-auto w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-semibold text-primary">管理員登入</h1>
          </CardTitle>
          <CardDescription>
            僅供族譜管理員使用。輸入管理員信箱後，以信中的 6 位數驗證碼登入。
            一般訪客不需要登入；若發現資料錯誤，請到「資料更正」留言。
          </CardDescription>
        </CardHeader>

        {step === 'email' ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              const parsed = emailSchema.safeParse(email.trim())
              if (!parsed.success) {
                setFieldError(parsed.error.issues[0]?.message ?? '電子郵件格式錯誤')
                return
              }
              setFieldError(null)
              send.mutate(parsed.data)
            }}
          >
            <CardContent className="grid gap-2">
              <Label htmlFor="login-email">電子郵件</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                aria-invalid={fieldError ? true : undefined}
                onChange={(e) => {
                  setEmail(e.target.value)
                }}
              />
              {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
              {send.isError ? (
                <Alert variant="destructive">
                  <AlertDescription>{authErrorMessage(send.error)}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
            <CardFooter className="mt-4">
              <Button type="submit" className="w-full" disabled={send.isPending}>
                {send.isPending ? <Loader2 className="animate-spin" /> : <Mail />}
                寄送驗證碼
              </Button>
            </CardFooter>
          </form>
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              const parsed = codeSchema.safeParse(code.trim())
              if (!parsed.success) {
                setFieldError(parsed.error.issues[0]?.message ?? '驗證碼格式錯誤')
                return
              }
              setFieldError(null)
              verify.mutate({ address: email.trim(), token: parsed.data })
            }}
          >
            <CardContent className="grid gap-2">
              <p className="text-sm text-muted-foreground">
                驗證碼已寄到 <span className="font-medium text-foreground">{email.trim()}</span>
                。請輸入信中的 6 位數驗證碼，或直接點擊信中的連結。
              </p>
              <Label htmlFor="login-code">驗證碼</Label>
              <Input
                id="login-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                aria-invalid={fieldError ? true : undefined}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''))
                }}
              />
              {fieldError ? <p className="text-sm text-destructive">{fieldError}</p> : null}
              {verify.isError ? (
                <Alert variant="destructive">
                  <AlertDescription>{authErrorMessage(verify.error)}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
            <CardFooter className="mt-4 flex-col gap-2">
              <Button type="submit" className="w-full" disabled={verify.isPending}>
                {verify.isPending ? <Loader2 className="animate-spin" /> : null}
                登入
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setStep('email')
                  setCode('')
                  verify.reset()
                }}
              >
                更換電子郵件或重新寄送
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
    </PageContainer>
  )
}
