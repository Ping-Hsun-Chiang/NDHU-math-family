# 08. Phase 1–10 開發計畫

每個 Phase 結束時回報：完成項目、修改檔案、執行的測試與結果、已知問題、下一階段計畫。每個獨立改動一個 commit（見 CONTRIBUTING.md）。

| Phase | 主題 | 主要產出 | 驗收測試 |
| --- | --- | --- | --- |
| 1 | 專案初始化、UI/UX、架構 | Vite + React + TS strict、Tailwind、shadcn/ui、Router（basename）、ESLint/Prettier、Vitest、主題色與版型（Header/Footer/AppShell）、各頁空殼與路由、`.env.example`、CI 骨架（typecheck/lint/test/build） | `npm run typecheck/lint/test/build` 全過；`base=/NDHU-math-family/` 下 preview 所有路由可直接開啟 |
| 2 | DB ER、Migration、RLS | `supabase/` 初始化、migrations 0001–0011、helper functions、integrity triggers、RLS、public views、`database.types.ts` | pgTAP：schema、自我/重複/跨家族/循環/無效人員阻擋、多直屬允許、未知直屬允許、軟刪除、guest 讀取與寫入阻擋、角色無法自升 |
| 3 | 首頁、家族列表、系友列表 | Home 統計（public_stats）、最新系友、Families 卡片、Member Directory（搜尋/屆別/家族篩選/排序/分頁）、Member Profile | Vitest 元件測試（MSW）；本機 Supabase seed 實測；未公開欄位不出現在回應中 |
| 4 | 世代樹狀圖 | `computeLayout`、ELK worker、MemberNode、屆別軸、搜尋定位、高亮、家族/屆別篩選、焦點模式、RWD | Vitest 族譜 10 情境；1,000 節點效能量測；Playwright 手機 viewport 截圖 |
| 5 | 登入、驗證、綁定 | Email OTP / Magic Link、`/auth/callback`、AuthProvider、帳號狀態、認領申請、管理員綁定 RPC | pgTAP：未驗證不可提出修改、綁定一對一、只有 admin 可綁定；E2E：登入流程（Inbucket 收信） |
| 6 | 個人 / 直屬申請 | Portal：個人資料申請、照片上傳（pending bucket）、直屬新增/修改/刪除申請、申請紀錄、補件 | pgTAP：只能申請自己、不能改狀態、不能直接改正式資料；元件測試表單驗證 |
| 7 | 管理後台與審核 | Dashboard、人員/家族/關係 CRUD、審核中心（diff、衝突提示）、核准/拒絕/退回 RPC、photo-promote Edge Function | pgTAP：核准原子性、重複審核阻擋、版本衝突阻擋、admin_logs 正確 |
| 8 | CSV 匯入匯出、紀錄 | CSV 範本、前端預檢（欄位/重複/ID/家族/循環）、`admin_import_batch` 交易式匯入、members/families/relationships.csv 匯出、完整 JSON 備份、操作紀錄頁 | 匯入錯誤整批回滾；匯出→清空→匯入 round-trip 一致 |
| 9 | 安全、效能、修正 | RLS 滲透測試（以 anon/auth/member JWT 直接呼叫 REST）、Storage 權限、Lighthouse、族譜大資料壓測、錯誤修正 | 完整測試報告 `docs/test-report.md` |
| 10 | 正式部署 | Supabase 正式專案設定、GitHub Secrets、Pages 啟用、管理員建立、全部交付文件 | 正式網址 smoke test：所有路由重新整理、登入回跳、資源載入 |

## 外部前置條件（需要你協助）

| 時間點 | 需要 |
| --- | --- |
| Phase 2 起 | 本機 Docker Desktop（跑 `supabase start` 與 pgTAP）|
| Phase 5 前 | Supabase Cloud 專案（URL、anon key；Service Role Key 只放 Supabase / GitHub Secrets，不給前端）|
| Phase 10 | GitHub Pages 設定為「GitHub Actions」來源；Supabase Auth Redirect URLs 加入 Pages 網址；SMTP（Supabase 內建寄信額度很低，正式上線建議設定自訂 SMTP）|
