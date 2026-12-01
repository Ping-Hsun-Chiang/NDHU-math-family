# Math Family Tree 2.0

國立東華大學應用數學系家族族譜暨系友傳承平台。

- 正式網站：<https://ping-hsun-chiang.github.io/NDHU-math-family/>
- 目前進度：**Phase 1 完成**（專案初始化、版型、路由、CI/CD）。各頁面功能依開發計畫陸續完成。

## 技術架構

- Frontend：React 19、TypeScript、Vite、Tailwind CSS v4、shadcn/ui、React Router、React Flow、ELK.js
- Backend：Supabase（PostgreSQL、Auth、Row Level Security、Storage、Edge Functions）
- Deployment：GitHub Actions → GitHub Pages

## 本機開發

需求：Node.js 22 以上。

```bash
npm install
cp .env.example .env.local   # 填入 Supabase URL 與 anon key
npm run dev
```

| 指令                              | 說明                                      |
| --------------------------------- | ----------------------------------------- |
| `npm run dev`                     | 開發伺服器                                |
| `npm run typecheck`               | TypeScript 檢查                           |
| `npm run lint`                    | ESLint                                    |
| `npm run format` / `format:check` | Prettier 格式化 / 檢查                    |
| `npm test`                        | Vitest 單元測試                           |
| `npm run build`                   | 正式建置（含 GitHub Pages 用 `404.html`） |
| `npm run preview`                 | 預覽建置結果                              |

### 環境變數

| 變數                     | 說明                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`      | Supabase 專案網址                                                                  |
| `VITE_SUPABASE_ANON_KEY` | **只能**放 anon / publishable key。程式偵測到 service role / secret key 會拒絕啟動 |
| `VITE_BASE_PATH`         | 部署子路徑，預設 `/NDHU-math-family/`；本機根目錄開發可設為 `/`                    |

## 部署

推送到 `main` 後，GitHub Actions 會依序執行 TypeScript 檢查、ESLint、Prettier、測試、建置，全部通過才部署到 GitHub Pages。

Supabase 連線資訊設定在 Repository → Settings → Secrets and variables → Actions → **Variables**：`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`（anon key 本來就會公開在前端，因此放在 Variables 即可；service role key 絕對不可放入）。

## 規劃文件

| #   | 文件                                                            |
| --- | --------------------------------------------------------------- |
| 01  | [需求分析](docs/planning/01-requirements-analysis.md)           |
| 02  | [系統架構](docs/planning/02-system-architecture.md)             |
| 03  | [資料庫設計（ER Diagram）](docs/planning/03-database-design.md) |
| 04  | [RLS 權限矩陣](docs/planning/04-rls-matrix.md)                  |
| 05  | [族譜視覺化方案](docs/planning/05-family-tree-visualization.md) |
| 06  | [申請與審核流程](docs/planning/06-request-review-flow.md)       |
| 07  | [專案目錄結構](docs/planning/07-project-structure.md)           |
| 08  | [開發計畫 Phase 1–10](docs/planning/08-development-plan.md)     |
| 09  | [技術風險與解決方案](docs/planning/09-technical-risks.md)       |
| 10  | [已確認決策](docs/planning/10-open-questions.md)                |

## 貢獻

請參閱 [CONTRIBUTING.md](CONTRIBUTING.md)。
