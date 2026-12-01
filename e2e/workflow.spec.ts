import { expect, type Page, test } from '@playwright/test'

/**
 * Admin workflows against the local stack. Uses the seeded admin account and
 * reads one-time codes from the local Mailpit inbox.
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
  await expect(page.getByRole('heading', { level: 1, name: '系統總覽' })).toBeVisible()
}

test.describe.configure({ mode: 'serial' })

test.beforeEach(({ browserName: _ }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Workflow runs once, on desktop.')
})

test('a visitor reports an error and the admin fixes it', async ({ browser }) => {
  const stamp = Date.now()
  const visitor = await browser.newPage()
  await visitor.goto('./members?year=112')
  await visitor.locator('main a[href*="/members/"]').first().click()
  const name = (await visitor.getByRole('heading', { level: 1 }).innerText()).trim()
  await visitor.getByRole('link', { name: '回報資料錯誤' }).click()
  await expect(visitor.getByText(/已選擇/)).toContainText(name)
  await visitor.getByLabel('留言內容').fill(`E2E ${stamp}：名字寫錯了`)
  await visitor.getByLabel('聯絡方式（選填）').fill('visitor@example.test')
  await visitor.getByRole('button', { name: '送出留言' }).click()
  await expect(visitor.getByText('已收到你的留言，謝謝！')).toBeVisible()

  // Visitors never see a sign-in button in the header.
  await expect(visitor.getByRole('banner').getByRole('link', { name: /登入/ })).toHaveCount(0)

  const admin = await browser.newPage()
  await signIn(admin, 'admin@example.test')
  await admin.goto('./admin/feedback')
  const card = admin.locator('[data-slot="card"]', { hasText: `E2E ${stamp}` })
  await expect(card).toBeVisible()
  await expect(card.getByText('visitor@example.test')).toBeVisible()

  // Fix the data from the link in the message, then mark it handled.
  await card.getByRole('link', { name: '修改此人資料' }).click()
  await admin
    .getByRole('row', { name: new RegExp(name) })
    .getByRole('button', { name: '編輯' })
    .click()
  await admin.getByLabel('姓名', { exact: true }).fill(`${name}修`)
  await admin.getByRole('button', { name: '儲存' }).click()
  await expect(admin.getByText('已更新系友資料')).toBeVisible()

  await admin.goto('./admin/feedback')
  await admin
    .locator('[data-slot="card"]', { hasText: `E2E ${stamp}` })
    .getByRole('button', { name: '標記為已處理' })
    .click()
  await expect(admin.getByText('已標記為已處理')).toBeVisible()

  await visitor.goto(`./members?q=${encodeURIComponent(`${name}修`)}`)
  await expect(visitor.getByText(`${name}修`)).toBeVisible()
})

test('signed-in accounts that are not admins cannot open the admin area', async ({ page }) => {
  await page.goto('./admin')
  await expect(page.getByRole('heading', { level: 1, name: '管理員登入' })).toBeVisible()
  await page.getByLabel('電子郵件').fill('nobody@example.test')
  await page.getByRole('button', { name: '寄送驗證碼' }).click()
  await expect(page.getByText('此信箱不是管理員帳號。')).toBeVisible()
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
