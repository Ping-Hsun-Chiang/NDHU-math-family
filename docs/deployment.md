# 部署說明（Supabase + GitHub Pages）

正式環境由兩部分組成：

- **Supabase Cloud**：PostgreSQL、Auth、Storage（資料與權限）
- **GitHub Pages**：前端靜態網站，由 GitHub Actions 自動建置與部署

網址：<https://ping-hsun-chiang.github.io/NDHU-math-family/>

## 1. 建立 Supabase 專案

1. 到 <https://supabase.com/dashboard> 建立專案（Region 建議選 `Northeast Asia (Tokyo)` 或 `Southeast Asia (Singapore)`），記下資料庫密碼。
2. Project Settings → API 取得：
   - **Project URL**（`https://<ref>.supabase.co`）
   - **anon / publishable key**（前端用）
   - service_role / secret key **不要複製到任何前端或 GitHub 設定**

## 2. 套用資料庫結構

在專案根目錄執行（`supabase login` 會開啟瀏覽器登入）：

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push          # 依序套用 supabase/migrations/*.sql
```

`supabase/seed.sql` 是**本機示範資料，不會也不應該推到正式環境**。

## 3. 設定 Auth

Dashboard → Authentication：

| 位置 | 設定 |
| --- | --- |
| URL Configuration → Site URL | `https://ping-hsun-chiang.github.io/NDHU-math-family/` |
| URL Configuration → Redirect URLs | `https://ping-hsun-chiang.github.io/NDHU-math-family/**` |
| Sign In / Providers → **Allow new users to sign up** | **關閉**（只有後台建立的管理員能登入） |
| Sign In / Providers → Email | 啟用 Email |
| Emails → Templates → Magic Link | 主旨與內容貼上 `supabase/templates/magic_link.html`（需含 `{{ .Token }}`） |
| Emails → SMTP Settings | 選用：只有管理員登入時寄信，內建額度通常足夠 |

## 4. 設定 GitHub

Repository → Settings → Secrets and variables → Actions → **Variables**（anon key 本來就會出現在前端，放 Variables 即可）：

| 名稱 | 值 |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_ANON_KEY` | anon / publishable key |

或用 GitHub CLI：

```bash
gh variable set VITE_SUPABASE_URL --body "https://<ref>.supabase.co"
gh variable set VITE_SUPABASE_ANON_KEY --body "<anon key>"
```

Settings → Pages → Build and deployment → Source 選 **GitHub Actions**（本專案已設定）。

## 5. 部署

推送到 `main` 即自動執行 `.github/workflows/deploy.yml`：TypeScript 檢查 → ESLint → Prettier → 單元測試 → 建置 → 部署。設定變數後若要立即重新部署：

```bash
gh workflow run deploy.yml
```

資料庫相關變更另有 `.github/workflows/db-test.yml`，會在 CI 中套用全部 migration、執行 `db lint` 與 pgTAP 測試。

## 6. 建立管理員與留言通知

- 管理員：依 [admin-setup.md](./admin-setup.md) 在後台建立帳號並加入 `admins`。
- 留言寄信：依 [feedback-email.md](./feedback-email.md) 設定 Resend API Key（選用）。

## 7. 匯入正式資料

管理後台 →「匯入匯出與備份」→ 下載 CSV 範本 → 填入家族、系友、直屬關係 → 預覽驗證 → 確認匯入。詳見頁面上的欄位說明。

## 8. 上線檢查清單

- [ ] `https://ping-hsun-chiang.github.io/NDHU-math-family/` 首頁統計數字正確
- [ ] 直接開啟 `/NDHU-math-family/families`、`/tree`、`/members/<id>` 並重新整理都能顯示
- [ ] 管理員從頁尾「管理員登入」收到驗證碼並進入管理後台
- [ ] 非管理員信箱無法登入（顯示「此信箱不是管理員帳號」）
- [ ] 在「資料更正」送出一則留言，管理後台「留言」看得到（有設定時也會收到信）
- [ ] 下載一份完整備份

## 9. 子路徑部署原理

| 項目 | 設定 |
| --- | --- |
| Vite `base` | `VITE_BASE_PATH`，CI 自動設為 `/<repository 名稱>/` |
| React Router | `basename = import.meta.env.BASE_URL` |
| 深層連結 | 建置後複製 `index.html` 為 `404.html`，GitHub Pages 對未知路徑回傳它，由前端路由接手（HTTP 狀態碼為 404，畫面正常） |
| 登入回跳 | `emailRedirectTo = <網站網址>/auth/callback` |
| 安全標頭 | 建置時注入 Content-Security-Policy 與 Referrer-Policy `<meta>`（GitHub Pages 無法設定回應標頭） |

若 repository 改名，`VITE_BASE_PATH` 會自動跟著改，但 Supabase 的 Site URL / Redirect URLs 需要手動更新。

## 10. 保活

Supabase 免費方案閒置 7 天會暫停專案。`.github/workflows/keepalive.yml` 每 3 天讀取一次公開統計（設定好 Variables 後自動生效）。
