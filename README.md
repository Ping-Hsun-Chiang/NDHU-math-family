# Math Family Tree 2.0

國立東華大學應用數學系家族族譜暨系友傳承平台。

- 網站：<https://ping-hsun-chiang.github.io/NDHU-math-family/>
- 公開族譜免登入瀏覽；系友修改資料一律提出申請，由最高管理員審核後才更新。
- 族譜採傳統世代樹狀圖：學長姐在上、學弟妹在下，同一級別排在同一列，支援多位直屬。

## 功能

| 對象       | 功能                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 訪客       | 首頁統計、家族列表、世代族譜（縮放、拖曳、搜尋定位、上下直屬高亮、家族 / 級別篩選、只看附近世代）、系友名錄（搜尋、篩選、排序、分頁）、系友個人頁 |
| 系友       | 電子郵件驗證碼登入、認領系友資料、個人資料與照片 / 公開設定申請、直屬關係新增 / 修改 / 刪除申請、申請紀錄與補件                                   |
| 最高管理員 | 系統總覽、審核中心（差異比對、衝突警告）、人員 / 家族 / 直屬關係管理、帳號綁定、CSV 匯入匯出、完整備份、操作紀錄                                  |

## 技術架構

- Frontend：React 19、TypeScript、Vite、Tailwind CSS v4、shadcn/ui、React Router、TanStack Query、React Flow、ELK.js（Web Worker）
- Backend：Supabase（PostgreSQL、Auth、Row Level Security、Storage），權限與業務規則全部在資料庫（RLS、trigger、`SECURITY DEFINER` RPC）
- Deployment：GitHub Actions → GitHub Pages（repository 子路徑）

## 文件

| 文件                                        | 內容                                                         |
| ------------------------------------------- | ------------------------------------------------------------ |
| [部署說明](docs/deployment.md)              | Supabase 專案設定、GitHub Pages、上線檢查清單                |
| [管理員建立與授權](docs/admin-setup.md)     | 建立 / 移轉最高管理員                                        |
| [系友帳號綁定流程](docs/account-binding.md) | 註冊、認領、核准、解除綁定                                   |
| [申請與審核流程](docs/request-review.md)    | 申請類型、狀態、原子性核准                                   |
| [資料備份與還原](docs/backup-restore.md)    | JSON 備份、還原腳本、資料庫備份                              |
| [測試報告](docs/test-report.md)             | 各類測試結果、效能數據、已知限制                             |
| [規劃文件](docs/planning/)                  | 需求分析、架構圖、ER Diagram、RLS 權限矩陣、族譜方案、流程圖 |

## 本機開發

需求：Node.js 22 以上、Docker Desktop。

```bash
npm install
npm run db:start          # 啟動本機 Supabase（套用 migration 與示範資料）
cp .env.example .env.local
# .env.local 填入本機值：
#   VITE_SUPABASE_URL=http://127.0.0.1:54321
#   VITE_SUPABASE_ANON_KEY=<npm run db:start 顯示的 PUBLISHABLE_KEY>
npm run dev               # http://localhost:5173/NDHU-math-family/
```

本機示範帳號（登入驗證碼寄到 Mailpit：<http://127.0.0.1:54324>）：

| 信箱                    | 身分             |
| ----------------------- | ---------------- |
| `admin@example.test`    | 最高管理員       |
| `member@example.test`   | 已驗證系友       |
| `newcomer@example.test` | 已註冊、尚未驗證 |

示範資料（家族名稱皆以「示範・」開頭）只存在本機，不會部署到正式環境。

### 指令

| 指令                                        | 說明                                                           |
| ------------------------------------------- | -------------------------------------------------------------- |
| `npm run dev` / `build` / `preview`         | 開發、正式建置（含 `404.html`）、預覽                          |
| `npm run check`                             | TypeScript、ESLint、Prettier、單元測試                         |
| `npm test`                                  | Vitest 單元與元件測試                                          |
| `npm run db:start` / `db:stop` / `db:reset` | 本機 Supabase                                                  |
| `npm run db:test`                           | pgTAP 資料庫與 RLS 測試                                        |
| `npm run db:types`                          | 由本機資料庫產生 TypeScript 型別                               |
| `npm run test:e2e`                          | 重設本機資料庫後執行 Playwright（使用本機 Chrome）             |
| `npm run test:security`                     | 重設本機資料庫後執行 REST 層級滲透測試（需先 `npm run build`） |

### 環境變數

| 變數                     | 說明                                                                           |
| ------------------------ | ------------------------------------------------------------------------------ |
| `VITE_SUPABASE_URL`      | Supabase 專案網址                                                              |
| `VITE_SUPABASE_ANON_KEY` | **只能**放 anon / publishable key；偵測到 service role / secret key 會拒絕啟動 |
| `VITE_BASE_PATH`         | 部署子路徑，預設 `/NDHU-math-family/`；CI 會自動設為 repository 名稱           |

## 專案結構

```
supabase/migrations   資料表、trigger、RLS、公開 view、RPC、Storage、匯入匯出
supabase/tests        pgTAP 測試
src/features          home / families / members / tree / auth / portal / admin
src/lib               Supabase 用戶端、錯誤碼對照、格式化
e2e                   Playwright 端對端測試
scripts               示範資料、還原備份、效能量測、滲透測試
```

## 貢獻

Commit 格式與分支規則請參閱 [CONTRIBUTING.md](CONTRIBUTING.md)。
