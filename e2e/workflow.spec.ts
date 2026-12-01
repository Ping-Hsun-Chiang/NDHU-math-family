import { expect, type Page, test } from '@playwright/test'

/**
 * Full request / review workflow against the local stack. Uses the seeded
 * local accounts and reads one-time codes from the local Mailpit inbox.
 * Run with a freshly reset database: `npm run test:e2e`.
 */
const MAILPIT = 'http://127.0.0.1:54324'

interface MailSummary {
  ID: string
  To: { Address: string }[]
  Created: string
}

async function latestCode(address: string, after: number): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch(`${MAILPIT}/api/v1/messages?limit=50`)
    const body = (await response.json()) as { messages: MailSummary[] }
    const message = body.messages.find(
      (m) =>
        m.To.some((t) => t.Address === address) && new Date(m.Created).getTime() >= after - 1000,
    )
    if (message) {
      const detail = (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as {
        Text: string
      }
      const code = /\b(\d{6})\b/.exec(detail.Text)?.[1]
      if (code) return code
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`No login code received for ${address}`)
}

async function signIn(page: Page, email: string) {
  await page.goto('./login')
  const started = Date.now()
  await page.getByLabel('電子郵件').fill(email)
  await page.getByRole('button', { name: '寄送驗證碼' }).click()
  await expect(page.getByLabel('驗證碼')).toBeVisible()
  await page.getByLabel('驗證碼').fill(await latestCode(email, started))
  await page.getByRole('button', { name: '登入' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '系友中心' })).toBeVisible()
}

test.describe.configure({ mode: 'serial' })

test.beforeEach(({ browserName: _ }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Workflow runs once, on desktop.')
})

test('newcomer claims a member and the admin approves the claim', async ({ browser }) => {
  const newcomer = await browser.newPage()
  await signIn(newcomer, 'newcomer@example.test')
  await expect(newcomer.getByText('尚未驗證')).toBeVisible()

  await newcomer.getByLabel('我的系友資料').fill('吳')
  await newcomer.getByRole('option').first().click()
  await newcomer.getByLabel('身分說明').fill('E2E 測試：認領資料')
  await newcomer.getByRole('button', { name: '送出認領申請' }).click()
  await expect(newcomer.getByText('認領申請審核中')).toBeVisible()

  const admin = await browser.newPage()
  await signIn(admin, 'admin@example.test')
  await admin.goto('./admin/reviews?tab=binding')
  const card = admin.locator('[data-slot="card"]', { hasText: 'E2E 測試：認領資料' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: '核准' }).click()
  await expect(admin.getByText('已核准')).toBeVisible()

  await newcomer.reload()
  await expect(newcomer.getByText('已驗證系友')).toBeVisible()
  await expect(newcomer.getByRole('tab', { name: '個人資料申請' })).toBeVisible()
})

test('member requests a profile change and the admin approves it', async ({ browser }) => {
  const stamp = `E2E 介紹 ${Date.now()}`
  const member = await browser.newPage()
  await signIn(member, 'member@example.test')
  await member.getByLabel('個人介紹', { exact: true }).fill(stamp)
  await member.getByText('公開個人介紹').click()
  await member.getByLabel('申請原因').fill('E2E：更新介紹')
  await member.getByRole('button', { name: '送出修改申請' }).click()
  await expect(member.getByText('已有申請審核中')).toBeVisible()

  // Members cannot see the admin area.
  await member.goto('./admin')
  await expect(member.getByText('沒有權限')).toBeVisible()

  const admin = await browser.newPage()
  await signIn(admin, 'admin@example.test')
  await admin.goto('./admin/reviews?tab=profile')
  const card = admin.locator('[data-slot="card"]', { hasText: 'E2E：更新介紹' })
  await expect(card.getByText(stamp)).toBeVisible()
  await card.getByRole('button', { name: '核准' }).click()
  await expect(admin.getByText('已核准')).toBeVisible()

  await member.goto('./portal')
  await member.getByRole('tab', { name: '申請紀錄' }).click()
  await expect(member.getByText('審核通過').first()).toBeVisible()
  await member.getByRole('link', { name: '查看公開頁面' }).click()
  await expect(member.getByText(stamp)).toBeVisible()
})

test('admin imports csv, sees errors first, then exports a backup', async ({ browser }) => {
  const admin = await browser.newPage()
  await signIn(admin, 'admin@example.test')
  await admin.goto('./admin/data')

  const stamp = Date.now()
  const family = `E2E家${stamp}`
  await admin.getByLabel('families.csv（家族）').setInputFiles({
    name: 'families.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`name,description\n${family},E2E 匯入`),
  })
  await admin.getByLabel('members.csv（人員）').setInputFiles({
    name: 'members.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      `ref,name,student_year,family\nA,匯入學長${stamp},110,${family}\nB,匯入學妹${stamp},111,${family}`,
    ),
  })
  // First a bad relationship (wrong year order) to prove nothing is written.
  await admin.getByLabel('relationships.csv（直屬關係）').setInputFiles({
    name: 'relationships.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('senior,junior\nB,A'),
  })
  await admin.getByRole('button', { name: '預覽並驗證' }).click()
  await expect(admin.getByText(/1 個錯誤，修正後才能匯入/)).toBeVisible()
  await expect(admin.getByRole('button', { name: '確認匯入' })).toBeDisabled()

  await admin.getByLabel('relationships.csv（直屬關係）').setInputFiles({
    name: 'relationships.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('senior,junior\nA,B'),
  })
  await admin.getByRole('button', { name: '預覽並驗證' }).click()
  await expect(admin.getByText('驗證通過')).toBeVisible()
  await admin.getByRole('button', { name: '確認匯入' }).click()
  await expect(admin.getByText(/人員新增 2/)).toBeVisible()

  const visitor = await browser.newPage()
  await visitor.goto(`./members?q=匯入學妹${stamp}`)
  await visitor.locator('main a[href*="/members/"]').first().click()
  await expect(visitor.getByText(`匯入學長${stamp}`)).toBeVisible()

  const downloadPromise = admin.waitForEvent('download')
  await admin.getByRole('button', { name: '完整備份（JSON）' }).click()
  const file = await downloadPromise
  expect(file.suggestedFilename()).toMatch(/^ndhu-math-family-backup-.*\.json$/)
})

test('admin manages relationships and the database enforces the rules', async ({ browser }) => {
  const admin = await browser.newPage()
  await signIn(admin, 'admin@example.test')
  await admin.goto('./admin/relationships')
  await admin.getByRole('combobox', { name: '家族' }).click()
  await admin.getByRole('option', { name: '示範・數論家' }).click()
  const rows = admin.locator('tbody tr')
  await expect(rows.first()).toBeVisible()
  const before = await rows.count()
  expect(before).toBeGreaterThan(5)

  // Same-year relationship is rejected by the client pre-check (and the DB).
  const seniorPicker = admin.getByLabel('直屬學長姐')
  const juniorPicker = admin.getByLabel('直屬學弟妹')
  const firstRow = (await rows.first().innerText()).split('\t')
  const seniorName = firstRow[0]?.replace(/（.*$/, '') ?? ''
  await seniorPicker.fill(seniorName)
  await admin.getByRole('option').first().click()
  await juniorPicker.fill(seniorName)
  await admin.getByRole('option').first().click()
  await admin.getByRole('button', { name: '新增' }).click()
  await expect(admin.getByText(/不能將自己設為自己的直屬|級別必須早於/)).toBeVisible()
  await expect(rows).toHaveCount(before)
})
