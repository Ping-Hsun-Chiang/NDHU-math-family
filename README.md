# Math Family Tree 2.0

國立東華大學應用數學系家族族譜。

- 網站：<https://ping-hsun-chiang.github.io/NDHU-math-family/>
- 輕量設計：只保存**家族（固定 13 個）、姓名、系級、直屬關係**；訪客免登入瀏覽，只有管理員登入維護資料。
- 族譜採傳統世代樹狀圖：學長姐在上、學弟妹在下，同一級別同一列，支援多位直屬。

## 功能

| 對象   | 功能                                                                                                                                     |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 訪客   | 首頁統計、家族列表、世代族譜（縮放、拖曳、搜尋定位、上下直屬高亮、家族 / 級別篩選、只看附近世代）、系友名錄、系友頁、**資料更正 / 留言** |
| 管理員 | 留言收件匣、系友 / 家族 / 直屬關係管理、CSV 匯入匯出、完整備份、操作紀錄                                                                 |

資料規則由資料庫強制：不可跨家族、學長姐級別必須早於學弟妹、不可重複、不可循環。

訪客留言會存入資料庫，並可設定自動寄信通知管理員（[設定方式](docs/operations.md#3-留言寄信通知)）。

## 技術架構

- Frontend：React 19、TypeScript、Vite、Tailwind CSS v4、shadcn/ui、React Router、TanStack Query、React Flow、ELK.js（Web Worker）
- Backend：Supabase（PostgreSQL、Auth、Row Level Security、pg_net、Vault）
- Deployment：GitHub Actions → GitHub Pages（repository 子路徑）

資料表只有 6 張：`families`、`members`、`relationships`、`admins`、`feedback`、`admin_logs`。

## 文件

| 文件                                    | 內容                             |
| --------------------------------------- | -------------------------------- |
| [architecture.md](docs/architecture.md) | 架構、資料、頁面、流程           |
| [operations.md](docs/operations.md)     | 部署、管理員、留言寄信、備份還原 |
| [test-report.md](docs/test-report.md)   | 測試結果                         |

## 本機開發

需求：Node.js 22 以上。一般前端開發連線到雲端 Supabase 即可，不需要 Docker；只有要在本機跑資料庫時才需要 Docker Desktop（資料庫與端對端測試平常由 GitHub Actions 執行）。

```bash
npm install
npm run db:start          # （選用，需 Docker）啟動本機 Supabase 並載入 1,000 人示範資料
cp .env.example .env.local
# .env.local：
#   VITE_SUPABASE_URL=http://127.0.0.1:54321
#   VITE_SUPABASE_ANON_KEY=<npm run db:start 顯示的 PUBLISHABLE_KEY>
npm run dev               # http://localhost:5173/NDHU-math-family/
```

本機管理員：`admin@example.test`（驗證碼寄到 Mailpit：<http://127.0.0.1:54324>）。示範資料在每次啟動時自動產生，家族名稱以「示範・」開頭，只存在本機。

| 指令                                        | 說明                                      |
| ------------------------------------------- | ----------------------------------------- |
| `npm run dev` / `build` / `preview`         | 開發、正式建置、預覽                      |
| `npm run check`                             | TypeScript、ESLint、Prettier、單元測試    |
| `npm run db:start` / `db:stop` / `db:reset` | 本機 Supabase                             |
| `npm run db:test`                           | pgTAP 資料庫測試                          |
| `npm run db:types`                          | 由本機資料庫產生 TypeScript 型別          |
| `npm run test:e2e`                          | 端對端測試（使用本機 Chrome）             |
| `npm run test:security`                     | REST 層級滲透測試（需先 `npm run build`） |

不需要本機資料庫時執行 `npm run db:stop`。Supabase CLI 不安裝在專案內，指令會在需要時以 `npx` 下載。

## 專案結構

```
supabase/migrations   6 支 migration：資料表（含固定 13 家）、規則、權限、匯入匯出、留言通知
supabase/tests        pgTAP 測試
src/features          home / families / members / tree / feedback / auth / admin
e2e                   Playwright 端對端測試
scripts               示範資料、還原備份、效能量測、滲透測試
```

## 貢獻

Commit 格式請參閱 [CONTRIBUTING.md](CONTRIBUTING.md)。
