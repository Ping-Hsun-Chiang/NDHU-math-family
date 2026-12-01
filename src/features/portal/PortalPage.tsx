import { BadgeCheck, Clock, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { PageContainer, PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { MyAccount } from '@/features/auth/api'
import { RequireSignIn } from '@/features/auth/guards'
import { BindingSection } from '@/features/portal/BindingSection'
import { formatYear } from '@/lib/format'

function AccountStatus({ account }: { account: MyAccount }) {
  let status: { icon: ReactNode; label: string; description: string }
  if (account.is_super_admin) {
    status = {
      icon: <ShieldCheck className="size-5 text-primary" />,
      label: '最高管理員',
      description: '可以管理所有正式資料與審核申請。',
    }
  } else if (account.is_verified_member) {
    status = {
      icon: <BadgeCheck className="size-5 text-emerald-600" />,
      label: '已驗證系友',
      description: '可以提出個人資料與直屬關係的修改申請。',
    }
  } else {
    status = {
      icon: <Clock className="size-5 text-amber-600" />,
      label: '尚未驗證',
      description: '已登入，但尚未完成系友身分驗證與資料綁定。',
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">帳號狀態</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-sm text-muted-foreground">登入信箱</p>
          <p className="font-medium break-all">{account.email}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">身分</p>
          <p className="flex items-center gap-2 font-medium">
            {status.icon}
            {status.label}
          </p>
          <p className="text-sm text-muted-foreground">{status.description}</p>
        </div>
        {account.member ? (
          <div className="sm:col-span-2">
            <p className="text-sm text-muted-foreground">已綁定的系友資料</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-medium">{account.member.name}</span>
              <Badge variant="secondary">{formatYear(account.member.student_year)}</Badge>
              <Badge variant="outline">{account.member.family_name}</Badge>
              <Button asChild variant="link" size="sm" className="px-0">
                <Link to={`/members/${account.member.id}`}>查看公開頁面</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

export function PortalContent({ account }: { account: MyAccount }) {
  return (
    <div className="mt-8 grid gap-6">
      <AccountStatus account={account} />
      {account.member ? null : <BindingSection account={account} />}
    </div>
  )
}

export default function PortalPage() {
  return (
    <RequireSignIn>
      {(account) => (
        <PageContainer>
          <PageHeader
            title="系友中心"
            description="查看帳號狀態、提出資料修改申請並追蹤審核進度。"
          />
          <PortalContent account={account} />
        </PageContainer>
      )}
    </RequireSignIn>
  )
}
