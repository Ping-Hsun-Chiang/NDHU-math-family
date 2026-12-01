# 02. 系統架構

## 2.1 架構總覽

```mermaid
flowchart LR
  subgraph Client["瀏覽器 (GitHub Pages 靜態站)"]
    UI["React + TypeScript SPA<br/>Vite / Tailwind / shadcn/ui"]
    RR["React Router<br/>basename = BASE_URL"]
    RF["React Flow 族譜畫布"]
    WK["Web Worker<br/>ELK.js layered layout"]
    SDK["supabase-js<br/>(anon key only)"]
    UI --- RR
    UI --- RF
    RF <--> WK
    UI --> SDK
  end

  subgraph Supabase
    AUTH["Supabase Auth<br/>Email OTP / Magic Link"]
    REST["PostgREST API"]
    subgraph PG["PostgreSQL"]
      PV["Public Views<br/>public_members / public_families / public_relationships"]
      RPC["SECURITY DEFINER RPC<br/>submit_* / approve_* / import_* / export_*"]
      TBL["Tables + RLS<br/>members / families / relationships / requests / logs"]
      TRG["Triggers<br/>同家族 / 防循環 / updated_at / version / audit"]
    end
    STO["Storage<br/>member-photos (public)<br/>member-photos-pending (private)"]
    EF["Edge Function (選用)<br/>photo-promote"]
  end

  subgraph GitHub
    REPO["Repository main"]
    GA["GitHub Actions<br/>typecheck → lint → test → build"]
    GP["GitHub Pages"]
  end

  SDK --> AUTH
  SDK --> REST
  SDK --> STO
  REST --> PV
  REST --> RPC
  REST --> TBL
  RPC --> TBL
  TBL --> TRG
  EF --> STO
  EF --> RPC
  REPO --> GA --> GP --> Client
```

## 2.2 分層責任

| 層 | 責任 | 不負責 |
| --- | --- | --- |
| Frontend | 呈現、表單即時驗證（UX 用）、族譜排版、路由 | 任何權限判斷的最終決定 |
| PostgREST | 將 view / table / RPC 暴露為 API | — |
| RLS | 每一列的讀寫權限 | 跨表業務規則 |
| Triggers | 不論寫入來源皆強制的資料完整性（同家族、防循環、有效人員） | 權限 |
| RPC (SECURITY DEFINER) | 需要跨表原子性的業務流程（審核、匯入、綁定） | — |
| Edge Function | 需要 service role 操作 Storage 的動作（搬移待審照片） | 一般 CRUD |

## 2.3 權限信任鏈

```mermaid
flowchart TD
  JWT["請求帶 JWT (auth.uid())"] --> F1{"is_super_admin()<br/>查 user_roles"}
  JWT --> F2{"current_member_id()<br/>查 member_account_bindings"}
  F1 -->|true| ADMIN["管理員權限"]
  F2 -->|有綁定且 user_roles = verified_member| MEMBER["系友權限 (僅限自己的 member_id)"]
  JWT -->|無 / 皆否| GUEST["僅公開 view"]
```

- `is_super_admin()`、`is_verified_member()`、`current_member_id()` 皆為 `STABLE SECURITY DEFINER`，`search_path` 鎖定為 `''` 或 `public`，避免被劫持。
- 角色只存在 `user_roles`；`user_roles` 對所有 API 角色無寫入權限，只能透過 SQL（系統管理者）或 `admin_bind_account()` RPC 寫入。
- 不讀取 `auth.users.raw_user_meta_data` 做任何權限判斷。

## 2.4 部署與路由

| 項目 | 設定 |
| --- | --- |
| Vite `base` | `process.env.VITE_BASE_PATH ?? '/NDHU-math-family/'` |
| Router | `createBrowserRouter(routes, { basename: import.meta.env.BASE_URL })` |
| 深層連結 | build 後複製 `dist/index.html` → `dist/404.html`，GitHub Pages 對未知路徑回傳 404.html 即載入 SPA |
| 靜態資源 | 一律 `import` 或使用 `import.meta.env.BASE_URL` 前綴，不寫死 `/` |
| Auth redirect | `emailRedirectTo = ${location.origin}${BASE_URL}auth/callback`，並加入 Supabase「Redirect URLs」白名單 |
| 環境變數 | `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY` 透過 GitHub Actions Secrets / Variables 注入 build |

> 404.html 方案的副作用：深層連結第一次回應的 HTTP 狀態碼為 404（內容正確）。對本站（不依賴 SEO 爬蟲索引個人頁）可接受；若日後需要，可改用 HashRouter（需另行確認）。

## 2.5 環境

| 環境 | Supabase | 前端 |
| --- | --- | --- |
| Local | `supabase start`（Docker） | `npm run dev` |
| CI | `supabase start` 跑 pgTAP（DB 測試 job） | Vitest + build |
| Production | Supabase Cloud 專案 | GitHub Pages |
