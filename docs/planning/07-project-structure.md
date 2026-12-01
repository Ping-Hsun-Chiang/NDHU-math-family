# 07. 專案目錄結構

```
NDHU-math-family/
├─ .github/
│  └─ workflows/
│     ├─ deploy.yml              # main: typecheck → lint → test → build → Pages
│     └─ db-test.yml             # PR / main: supabase start + pgTAP
├─ docs/
│  ├─ planning/                  # 本規劃文件
│  ├─ admin-setup.md             # 管理員建立與授權
│  ├─ account-binding.md         # 系友帳號綁定流程
│  ├─ request-review.md          # 申請與審核操作手冊
│  ├─ backup-restore.md          # 備份與還原
│  ├─ deployment.md              # GitHub Pages / Supabase 部署
│  └─ test-report.md             # 測試報告
├─ public/
│  ├─ favicon.svg
│  └─ images/                    # 預設頭像、Logo
├─ scripts/
│  ├─ copy-404.mjs               # build 後產生 dist/404.html
│  └─ generate-seed.mjs          # 產生大型測試資料
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                # 依時間戳排序，一個 migration 一個主題
│  │  ├─ 0001_extensions.sql
│  │  ├─ 0002_core_tables.sql
│  │  ├─ 0003_auth_tables.sql
│  │  ├─ 0004_request_tables.sql
│  │  ├─ 0005_helper_functions.sql
│  │  ├─ 0006_integrity_triggers.sql
│  │  ├─ 0007_rls_policies.sql
│  │  ├─ 0008_public_views.sql
│  │  ├─ 0009_request_rpcs.sql
│  │  ├─ 0010_admin_rpcs.sql
│  │  └─ 0011_storage.sql
│  ├─ functions/
│  │  └─ photo-promote/index.ts
│  ├─ seed.sql                   # 僅本機開發用的示範資料（不進正式環境）
│  └─ tests/                     # pgTAP
│     ├─ 01_schema.test.sql
│     ├─ 02_relationship_rules.test.sql
│     ├─ 03_rls_guest.test.sql
│     ├─ 04_rls_member.test.sql
│     ├─ 05_review_flow.test.sql
│     └─ 06_import_export.test.sql
├─ src/
│  ├─ main.tsx
│  ├─ App.tsx
│  ├─ router.tsx                 # createBrowserRouter + basename
│  ├─ index.css                  # Tailwind + 主題色變數
│  ├─ lib/
│  │  ├─ supabase.ts             # client（anon key）
│  │  ├─ database.types.ts       # supabase gen types 產生
│  │  ├─ env.ts                  # 環境變數驗證（zod）
│  │  └─ utils.ts
│  ├─ components/
│  │  ├─ ui/                     # shadcn/ui 元件
│  │  ├─ layout/                 # Header / Footer / AppShell
│  │  └─ common/                 # Avatar / EmptyState / Pagination ...
│  ├─ features/
│  │  ├─ auth/                   # AuthProvider, useSession, RequireRole
│  │  ├─ home/
│  │  ├─ families/
│  │  ├─ members/                # Directory, Profile
│  │  ├─ tree/
│  │  │  ├─ FamilyTreePage.tsx
│  │  │  ├─ MemberNode.tsx
│  │  │  ├─ YearAxis.tsx
│  │  │  ├─ layout/
│  │  │  │  ├─ elk.worker.ts
│  │  │  │  ├─ computeLayout.ts  # 純函式：rank、y 覆寫、重疊修正
│  │  │  │  └─ graph.ts          # ancestors / descendants / focus subgraph
│  │  │  └─ __tests__/
│  │  ├─ portal/                 # 系友中心：狀態、申請表單、申請紀錄
│  │  └─ admin/
│  │     ├─ dashboard/
│  │     ├─ members/
│  │     ├─ families/
│  │     ├─ relationships/
│  │     ├─ reviews/
│  │     ├─ bindings/
│  │     ├─ import-export/       # CSV 解析（papaparse）、預檢、送出
│  │     └─ logs/
│  ├─ hooks/
│  └─ test/                      # Vitest setup、MSW handlers
├─ e2e/                          # Playwright
├─ .env.example
├─ components.json               # shadcn 設定
├─ eslint.config.js
├─ index.html
├─ package.json
├─ tailwind.config.ts
├─ tsconfig.json / tsconfig.app.json / tsconfig.node.json
├─ vite.config.ts
├─ vitest.config.ts
├─ playwright.config.ts
├─ CONTRIBUTING.md
└─ README.md
```

## 主要套件

| 類別 | 套件 |
| --- | --- |
| 核心 | react, react-dom, react-router-dom, typescript, vite |
| UI | tailwindcss, shadcn/ui (radix-ui), lucide-react, sonner |
| 資料 | @supabase/supabase-js, @tanstack/react-query |
| 表單 | react-hook-form, zod, @hookform/resolvers |
| 族譜 | @xyflow/react, elkjs |
| CSV | papaparse |
| 測試 | vitest, @testing-library/react, msw, @playwright/test, pgTAP（Supabase CLI） |
| 品質 | eslint (typescript-eslint, react-hooks), prettier |
