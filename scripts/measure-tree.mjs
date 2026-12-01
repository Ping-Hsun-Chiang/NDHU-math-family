/* global requestAnimationFrame -- used inside page.evaluate (runs in the browser) */
// Measures family-tree load and interaction performance in a real browser.
//
// 1. Load large data:   node scripts/generate-seed.mjs --members 4000 --out big.sql
//                       npx supabase db reset --no-seed
//                       docker exec -i supabase_db_ndhu-math-family psql -U postgres < big.sql
// 2. Build and serve:   npm run build && npx vite preview --port 4173
// 3. Measure:           node scripts/measure-tree.mjs
import { chromium, devices } from '@playwright/test'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/NDHU-math-family/'

async function measure(label, contextOptions) {
  const browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext(contextOptions)
  const page = await context.newPage()

  // Resolve the first family id through the redirect from /tree.
  await page.goto(`${BASE}tree`)
  await page.waitForURL(/\/tree\/[0-9a-f-]{36}/)
  const treeUrl = page.url()

  const started = Date.now()
  await page.goto(treeUrl)
  await page.locator('.react-flow__node-member').first().waitFor()
  const firstRender = Date.now() - started
  const members = await page.getByText(/共 \d+ 人/).innerText()
  const rendered = await page.locator('.react-flow__node-member').count()

  // Interaction: zoom in and out, then measure frame rate while panning.
  const canvas = page.getByLabel('家族族譜圖')
  const box = await canvas.boundingBox()
  const fps = await page.evaluate(async () => {
    let frames = 0
    const start = performance.now()
    await new Promise((resolve) => {
      const tick = () => {
        frames += 1
        if (performance.now() - start < 2000) requestAnimationFrame(tick)
        else resolve(undefined)
      }
      requestAnimationFrame(tick)
    })
    return Math.round((frames * 1000) / (performance.now() - start))
  })
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    for (let i = 0; i < 5; i += 1) await page.mouse.wheel(0, -300)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3, { steps: 20 })
    await page.mouse.up()
  }

  // Selecting a member highlights its lineage.
  const selectStart = Date.now()
  await page.locator('.react-flow__node-member').first().click()
  await page.getByRole('complementary', { name: '選取的系友' }).waitFor()
  const selectTime = Date.now() - selectStart

  console.log(
    `${label}: ${members}，首次顯示 ${firstRender} ms，畫面中渲染節點 ${rendered} 個，閒置幀率約 ${fps} fps，點選高亮 ${selectTime} ms`,
  )
  await browser.close()
}

await measure('桌機', devices['Desktop Chrome'])
await measure('手機', devices['Pixel 7'])
