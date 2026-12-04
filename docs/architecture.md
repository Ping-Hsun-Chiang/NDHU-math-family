# 架構與流程

## 1. 整體架構

```mermaid
flowchart LR
  subgraph Browser["瀏覽器（GitHub Pages 靜態網站）"]
    Pages["React 頁面"]
    Tree["族譜：React Flow + ELK（Web Worker）"]
  end
  subgraph Supabase["Supabase 雲端"]
    Auth["Auth：管理員驗證碼登入"]
    API["REST API"]
    DB[("PostgreSQL\n6 張表 + 規則 + 權限")]
    Mail["pg_net → Resend\n留言寄信"]
  end
  GH["GitHub Actions\n檢查 → 測試 → 部署"]

  Pages -->|讀公開資料、送留言| API
  Pages -->|管理員登入| Auth
  API --> DB
  DB --> Mail
  GH -->|部署| Browser
```

- 前端是純靜態網站，沒有自己的伺服器。
- 所有權限與資料規則都在資料庫裡執行；前端的檢查只是為了即時提示。
- 網站只用 Supabase 的公開金鑰（anon key），就算被看到也只能讀公開資料與送留言。

## 2. 資料

| 資料表 | 內容 | 誰能讀 | 誰能改 |
| --- | --- | --- | --- |
| `families` | 固定 13 個家族：編號 1–13、名稱、介紹 | 所有人（經公開 view） | 管理員只能改名稱與介紹；不能新增、刪除、改編號 |
| `members` | 姓名、系級（民國年）、家族 | 所有人（經公開 view） | 管理員 |
| `relationships` | 直屬學長姐 → 學弟妹 | 所有人（經公開 view） | 管理員 |
| `feedback` | 訪客留言 | 管理員 | 訪客只能新增；管理員可標記處理、刪除 |
| `admins` | 管理員帳號 | 管理員 | 只能在 Supabase SQL Editor 新增 |
| `admin_logs` | 所有資料異動紀錄 | 管理員 | 自動寫入，不可修改 |

**資料規則（資料庫強制）**

- 直屬雙方必須同家族。
- 學長姐的級別必須早於學弟妹，同級不能互為直屬。
- 不可重複、不可指向自己、不可形成循環。
- 系友仍有直屬關係時，不能單獨改家族，要用「搬移家族」：此系友與其所有下屬（學弟妹、學弟妹的學弟妹⋯）一起搬，與原家族學長姐的直屬會被移除，搬移前會先預覽；改級別不能破壞先後順序。
- 刪除系友會一併刪除他的直屬關係。

## 3. 頁面

| 網址 | 內容 | 需要登入 |
| --- | --- | --- |
| `/` | 首頁：統計數字、最新系友 | 否 |
| `/families` | 13 個家族與人數 | 否 |
| `/tree/:家族` | 世代族譜：縮放、搜尋定位、點人物高亮上下直屬、級別篩選、只看附近世代 | 否 |
| `/members` | 系友名錄：姓名搜尋、級別 / 家族篩選、排序、分頁 | 否 |
| `/members/:id` | 系友頁：直屬學長姐與學弟妹、在族譜中查看、回報資料錯誤 | 否 |
| `/feedback` | 資料更正 / 留言 | 否 |
| `/login` | 管理員登入（頁尾連結） | — |
| `/admin` | 管理後台：總覽、留言、系友、家族、直屬關係、匯入匯出與備份、操作紀錄 | 管理員 |
| `/admin/members/:id` | 單一系友編輯：姓名與級別、搬移家族（連同下屬）、修改 / 新增 / 移除直屬學長姐與學弟妹（可直接輸入姓名，找不到就新增為新系友） | 管理員 |

## 4. 流程

### 訪客回報資料錯誤

```mermaid
sequenceDiagram
  actor V as 訪客
  participant W as 網站
  participant DB as 資料庫
  actor A as 管理員
  V->>W: 系友頁「回報資料錯誤」或「資料更正」
  W->>DB: 新增留言（只能新增，讀不回來）
  DB-->>A: 寄信通知（有設定 Resend 時）
  A->>W: 管理後台 → 留言
  A->>W: 點「修改此人資料」→ 該系友編輯頁：改姓名級別、搬移家族、調整上下直屬
  A->>W: 標記為已處理
```

### 管理員登入

1. 頁尾「管理員登入」→ 輸入信箱。
2. 只有事先在 Supabase 建立、且列在 `admins` 的帳號會收到數字驗證碼（6～10 碼，依 Supabase 設定）；網站無法註冊新帳號。
3. 輸入驗證碼進入管理後台。

### 大量匯入

1. 管理後台 →「匯入匯出與備份」→ 上傳 `members.csv`、`relationships.csv`（家族用名稱或編號 1–13）。
2. 「預覽並驗證」會列出所有錯誤與警告（缺欄位、找不到家族或系友、跨家族、級別順序、循環、可能重複的人）。
3. 沒有錯誤才能「確認匯入」；資料庫在單一交易中寫入，任何一列失敗就整批不寫入。

## 5. 程式結構

```
src/
  features/
    home/ families/ members/ tree/   公開頁面
    feedback/                        資料更正表單
    auth/                            管理員登入與守門
    admin/                           管理後台（含 data/：CSV 解析與匯入驗證）
    public/                          公開資料查詢、直屬規則檢查
  components/                        版面、共用元件、shadcn/ui
  lib/                               Supabase 用戶端、錯誤訊息、格式化
supabase/
  migrations/   7 支：schema、tables、rules、access、import_export、feedback_notification、move_member_family
  tests/        pgTAP 資料庫測試
e2e/            Playwright 端對端測試
scripts/        示範資料產生、備份還原、滲透測試、API 就緒等待、404 頁
```

## 6. 測試與部署

| 在哪裡跑 | 內容 |
| --- | --- |
| 本機 `npm run check` | 型別、ESLint、格式、前端單元測試（不需要 Docker） |
| GitHub：CI and Deploy | 同上 + 建置；`main` 通過後部署到 GitHub Pages |
| GitHub：Database Tests | 套用 migration、db lint、pgTAP |
| GitHub：Integration Tests | 啟動 Supabase 與 1,000 人示範資料，跑滲透測試與端對端測試 |
| GitHub：Keep-alive | 每 3 天讀一次公開統計，避免免費 Supabase 專案暫停 |

需要 Docker 的測試都在 GitHub 上執行，你的電腦只需要 Node.js 與 `node_modules`。
