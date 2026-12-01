import { PagePlaceholder } from '@/components/common/PagePlaceholder'

export default function LoginPage() {
  return (
    <PagePlaceholder
      title="系友登入"
      description="以電子郵件驗證碼登入。登入後需經管理員確認身分才能提出資料修改申請。"
      phase={5}
    />
  )
}
