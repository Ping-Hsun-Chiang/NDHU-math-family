# 營運手冊

部署、管理員、留言寄信與備份還原。架構說明請見 [architecture.md](./architecture.md)。

## 1. 部署（Supabase + GitHub Pages）

正式環境由兩部分組成：

- **Supabase Cloud**：PostgreSQL、Auth、Storage（資料與權限）
- **GitHub Pages**：前端靜態網站，由 GitHub Actions 自動建置與部署

網址：<https://ping-hsun-chiang.github.io/NDHU-math-family/>

### 1. 建立 Supabase 專案

1. 到 <https://supabase.com/dashboard> 建立專案（Region 建議選 `Northeast Asia (Tokyo)` 或 `Southeast Asia (Singapore)`），記下資料庫密碼。
2. Project Settings → API 取得：
   - **Project URL**（`https://<ref>.supabase.co`）
   - **anon / publishable key**（前端用）
   - service_role / secret key **不要複製到任何前端或 GitHub 設定**

### 2. 套用資料庫結構

在專案根目錄執行（`supabase login` 會開啟瀏覽器登入）：

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push          # 依序套用 supabase/migrations/*.sql
```

`supabase/seed.sql` 是**本機示範資料，不會也不應該推到正式環境**。

### 3. 設定 Auth

Dashboard → Authentication：

| 位置 | 設定 |
| --- | --- |
| URL Configuration → Site URL | `https://ping-hsun-chiang.github.io/NDHU-math-family/` |
| URL Configuration → Redirect URLs | `https://ping-hsun-chiang.github.io/NDHU-math-family/**` |
| Sign In / Providers → **Allow new users to sign up** | **關閉**（只有後台建立的管理員能登入） |
| Sign In / Providers → Email | 啟用 Email |
| Emails → Templates → Magic Link | 主旨與內容貼上 `supabase/templates/magic_link.html`（需含 `{{ .Token }}`） |
| Emails → SMTP Settings | 選用：只有管理員登入時寄信，內建額度通常足夠 |

### 4. 設定 GitHub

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

### 5. 部署

推送到 `main` 即自動執行 `.github/workflows/deploy.yml`：TypeScript 檢查 → ESLint → Prettier → 單元測試 → 建置 → 部署。設定變數後若要立即重新部署：

```bash
gh workflow run deploy.yml
```

資料庫相關變更另有 `.github/workflows/db-test.yml`，會在 CI 中套用全部 migration、執行 `db lint` 與 pgTAP 測試。

### 6. 建立管理員與留言通知

- 管理員：依[第 2 節](#2-管理員)在後台建立帳號並加入 `admins`。
- 留言寄信：依[第 3 節](#3-留言寄信通知)設定 Resend API Key（選用）。

### 7. 匯入正式資料

管理後台 →「匯入匯出與備份」→ 下載 CSV 範本 → 填入家族、系友、直屬關係 → 預覽驗證 → 確認匯入。詳見頁面上的欄位說明。

### 8. 上線檢查清單

- [ ] `https://ping-hsun-chiang.github.io/NDHU-math-family/` 首頁統計數字正確
- [ ] 直接開啟 `/NDHU-math-family/families`、`/tree`、`/members/<id>` 並重新整理都能顯示
- [ ] 管理員從頁尾「管理員登入」收到驗證碼並進入管理後台
- [ ] 非管理員信箱無法登入（顯示「此信箱不是管理員帳號」）
- [ ] 在「資料更正」送出一則留言，管理後台「留言」看得到（有設定時也會收到信）
- [ ] 下載一份完整備份

### 9. 子路徑部署原理

| 項目 | 設定 |
| --- | --- |
| Vite `base` | `VITE_BASE_PATH`，CI 自動設為 `/<repository 名稱>/` |
| React Router | `basename = import.meta.env.BASE_URL` |
| 深層連結 | 建置後複製 `index.html` 為 `404.html`，GitHub Pages 對未知路徑回傳它，由前端路由接手（HTTP 狀態碼為 404，畫面正常） |
| 登入回跳 | `emailRedirectTo = <網站網址>/auth/callback` |
| 安全標頭 | 建置時注入 Content-Security-Policy 與 Referrer-Policy `<meta>`（GitHub Pages 無法設定回應標頭） |

若 repository 改名，`VITE_BASE_PATH` 會自動跟著改，但 Supabase 的 Site URL / Redirect URLs 需要手動更新。

### 10. 保活

Supabase 免費方案閒置 7 天會暫停專案。`.github/workflows/keepalive.yml` 每 3 天讀取一次公開統計（設定好 Variables 後自動生效）。

## 2. 管理員

網站只有管理員需要登入；訪客不需要帳號。網站**不開放註冊**（`shouldCreateUser: false`，且 Supabase 關閉 sign-up），管理員帳號只能在 Supabase 後台建立，權限只來自資料庫 `public.admins` 表。

### 1. 建立管理員帳號

1. Supabase Dashboard → **Authentication → Users → Add user → Create new user**
   - Email：管理員信箱
   - 勾選 **Auto Confirm User**（密碼可隨意填，網站不使用密碼登入）
2. **SQL Editor** 執行：

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'admin@example.com'
on conflict do nothing;
```

3. 到網站頁尾點「管理員登入」，輸入信箱，用信中的 6 位數驗證碼登入，就會進入管理後台。

### 2. 新增第二位管理員 / 交接

重複第 1 節即可。交接時先新增新管理員並確認可登入，再移除舊管理員：

```sql
delete from public.admins
where user_id = (select id from auth.users where email = 'old-admin@example.com');
```

如果舊帳號也不再需要，可在 Authentication → Users 刪除。

### 3. 查看目前的管理員

```sql
select u.email, a.created_at
from public.admins a join auth.users u on u.id = a.user_id;
```

管理員的新增與移除都會寫入操作紀錄（`target_type = 'admins'`）。

### 4. 安全注意事項

- **Service Role Key / Secret Key 絕對不可放進前端或 GitHub Variables。** 前端只用 anon / publishable key，程式偵測到 secret key 會拒絕啟動。
- 一般人即使取得 anon key 也只能讀公開資料與送出留言，無法讀取留言或修改資料（已由 `npm run test:security` 驗證）。
- 登入安全取決於管理員信箱，建議開啟信箱的兩步驟驗證。

## 3. 留言寄信通知

訪客在「資料更正 / 留言」送出後，留言會存在資料庫，管理員可在「管理後台 → 留言」查看。
另外可以設定讓資料庫在收到留言時**自動寄信給管理員**。

寄信透過 [Resend](https://resend.com)（免費方案每月 3,000 封）：資料庫以 `pg_net` 直接呼叫 Resend API，不需要另外架伺服器。沒有設定時，留言照常保存，只是不寄信。

### 設定步驟

1. 到 <https://resend.com> 註冊並建立 API Key（權限選 Sending access）。
   - 未驗證網域時，Resend 只能寄到**你註冊 Resend 的那個信箱**，剛好適合寄給管理員自己。
2. Supabase Dashboard → **SQL Editor** 執行（把值換成你的）：

```sql
select vault.create_secret('re_xxxxxxxx', 'resend_api_key');
select vault.create_secret('你的信箱@example.com', 'feedback_notify_email');
select vault.create_secret('https://ping-hsun-chiang.github.io/NDHU-math-family/', 'site_url');
-- 選用：若已在 Resend 驗證網域，可自訂寄件者
-- select vault.create_secret('東華應數家族族譜 <noreply@你的網域>', 'feedback_from_email');
```

3. 到網站「資料更正」送一則測試留言，幾秒內應收到「族譜留言：…」的信。

金鑰以 Supabase Vault 加密保存，不會出現在網站或 GitHub。

### 修改或停用

```sql
-- 更換 API Key
update vault.secrets set secret = 're_新的key' where name = 'resend_api_key';
-- 停止寄信（留言仍會保存）
delete from vault.secrets where name = 'resend_api_key';
-- 查看最近的寄送結果
select status_code, content, created from net._http_response order by created desc limit 5;
```

### 防濫用

- 留言只能新增，訪客無法讀取任何留言。
- 全站 10 分鐘內超過 30 則留言時會暫停接受（`FEEDBACK_RATE_LIMIT`）。
- 表單有隱藏的機器人陷阱欄位。

## 4. 備份與還原

建議同時使用兩層備份：

| 層級 | 內容 | 適用情境 |
| --- | --- | --- |
| 網站內 JSON 備份 | 家族、系友、直屬關係、管理員名單、留言、操作紀錄 | 日常備份、誤刪資料後還原 |
| Supabase 資料庫備份 | 整個 PostgreSQL（含管理員登入帳號 `auth.users`） | 專案層級災難復原 |

### 1. 網站內備份（建議每月與每次大量匯入前）

1. 以管理員登入 →「管理後台 → 匯入匯出與備份」。
2. 按「完整備份（JSON）」，下載 `ndhu-math-family-backup-<時間>.json`。
3. 檔案包含訪客留言（可能有聯絡方式）與操作紀錄，**請存放在只有管理員能存取的位置**，不要上傳到公開的地方。

同一頁也可匯出 `members.csv`、`families.csv`、`relationships.csv`，方便用 Excel 檢視或修改後重新匯入。

### 2. 由 JSON 備份還原

```bash
# 只補回不存在的資料（不覆蓋現有資料）
node scripts/restore-backup.mjs ndhu-math-family-backup-xxxx.json > restore.sql

# 以備份完全取代目前的系友與直屬關係（會刪除備份之後新增的資料）
node scripts/restore-backup.mjs ndhu-math-family-backup-xxxx.json --replace > restore.sql
```

把 `restore.sql` 的內容貼到 Supabase Dashboard → **SQL Editor** 執行。腳本：

- 在單一交易中執行，失敗就整批回滾。
- 家族名稱與介紹依編號 1–13 還原；系友接回相同編號的家族，再還原直屬關係（仍經過同家族、級別先後、防循環的資料庫檢查）與留言。
- 管理員權限只還原給目前仍存在的登入帳號。
- 還原時不會觸發留言寄信或留言流量限制。
- 最後顯示家族、系友、直屬關係的筆數供核對。

已在本機驗證：匯出 → 清空 → 還原，筆數完全一致（4 家族／1,000 系友／1,025 直屬關係／3 則留言），且還原時沒有寄出任何通知信。

### 3. Supabase 資料庫備份

- **Pro 以上方案**：Dashboard → Database → Backups 有每日自動備份，可直接還原（Pro 方案亦可啟用 PITR）。
- **免費方案**：沒有可下載的自動備份，請以 Supabase CLI 手動匯出：

```bash
npx supabase login
npx supabase link --project-ref <專案代號>
npx supabase db dump -f schema.sql                                  # 結構
npx supabase db dump -f data.sql --data-only                        # public 等 schema 的資料
npx supabase db dump -f auth.sql --data-only --schema auth          # 管理員登入帳號
```

> 不要把資料庫連線字串或 dump 檔放在公開的 GitHub repository 或 Actions artifacts（公開 repository 的 artifacts 任何人都能下載）。

### 4. 建議的備份節奏

| 時機 | 動作 |
| --- | --- |
| 每月 | 下載網站 JSON 備份 |
| 大量 CSV 匯入前 | 下載網站 JSON 備份 |
| 每學期 | 以 CLI 匯出完整資料庫（含 auth） |
| 管理員交接時 | 交付最新備份與本文件 |
