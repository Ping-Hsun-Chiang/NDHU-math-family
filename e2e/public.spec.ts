import { expect, type Page, test } from '@playwright/test'

/** The page must never scroll sideways on phones or tablets. */
async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
}

test('home shows live statistics from the database', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1, name: '東華應數家族族譜' })).toBeVisible()
  await expect(page.getByText('家族總數')).toBeVisible()
  // Counts come from the database (other tests may add rows, so check the shape).
  const familyCount = page.getByText('家族總數').locator('xpath=ancestor::*[@data-slot="card"][1]')
  await expect(familyCount.getByText(/^\d+$/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('deep links work under the repository sub-path', async ({ page }) => {
  const response = await page.goto('./families')
  // GitHub Pages serves 404.html for deep links; locally preview serves index.html.
  expect(response?.ok() ?? false).toBe(true)
  await expect(page.getByRole('heading', { level: 1, name: '家族' })).toBeVisible()
  await expect(page.getByText('示範・第 1 家')).toBeVisible()
  await page.reload()
  await expect(page.getByText('示範・第 1 家')).toBeVisible()
})

test('directory filters and opens a profile', async ({ page }) => {
  await page.goto('./members?year=112')
  await expect(page.getByText(/共 \d+ 位系友/)).toBeVisible()
  await page.locator('main a[href*="/members/"]').first().click()
  await expect(page.getByText('直屬學長姐')).toBeVisible()
  await expect(page.getByText('直屬學弟妹')).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('family tree renders generations and highlights lineage', async ({ page }) => {
  await page.goto('./tree')
  await expect(page).toHaveURL(/\/tree\/[0-9a-f-]{36}/)
  // Pick a seeded demo family; other tests may create small families.
  await page.getByRole('combobox', { name: '選擇家族' }).click()
  await page.getByRole('option', { name: '示範・第 1 家' }).click()
  const canvas = page.getByLabel('家族族譜圖')
  // Layout runs in a worker; allow for CPU contention when many browsers run in parallel.
  await expect(canvas).toBeVisible({ timeout: 20_000 })

  const nodes = canvas.locator('.react-flow__node-member')
  await expect(nodes.first()).toBeVisible()
  expect(await nodes.count()).toBeGreaterThan(5)
  await expect(page.getByText(/^\d+ 級$/).first()).toBeVisible()

  // Search and locate a member, then check the lineage panel.
  const name = (await nodes.first().innerText()).trim().split(/\s+/)[0] ?? ''
  await page.getByLabel('搜尋定位').fill(name.slice(0, 1))
  await page.getByRole('option').first().click()
  await expect(page.getByRole('complementary', { name: '選取的系友' })).toBeVisible()
  await expect(page.getByText(/上代 \d+ 人・下代 \d+ 人/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('profile locates the member in the tree', async ({ page }) => {
  await page.goto('./members?year=105')
  await page.locator('main a[href*="/members/"]').first().click()
  await page.getByRole('link', { name: '在族譜中查看' }).click()
  await expect(page).toHaveURL(/focus=/)
  await expect(page.getByRole('complementary', { name: '選取的系友' })).toBeVisible()
})

test('no Content-Security-Policy violations on public pages', async ({ page }) => {
  const violations: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text())
  })
  for (const path of ['./', './families', './members', './tree']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
  }
  await expect(page.getByLabel('家族族譜圖')).toBeVisible({ timeout: 20_000 })
  expect(violations).toEqual([])
})
