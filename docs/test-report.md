# 測試報告

測試日期：2026-12-01　環境：Windows 11、Node.js 24、本機 Supabase（CLI 3.4.0，PostgreSQL 17）、Google Chrome

## 1. 總覽

| 測試類型 | 工具 | 指令 | 結果 |
| --- | --- | --- | --- |
| 資料庫函式靜態檢查 | `supabase db lint` | `supabase db lint --level warning` | 0 個問題 |
| 資料庫 / RLS / 審核流程 | pgTAP | `npm run db:test` | **138 / 138 通過**（6 個檔案） |
| 前端單元與元件測試 | Vitest + Testing Library | `npm test` | **88 / 88 通過**（14 個檔案） |
| 端對端（正式建置、子路徑） | Playwright + Chrome | `npm run test:e2e` | **22 / 22 通過**（桌機、手機 Pixel 7、平板 Galaxy Tab S9） |
| REST 層級滲透測試 | 自製腳本 | `npm run test:security` | **16 / 16 通過** |
| 型別、Lint、格式 | tsc / ESLint / Prettier | `npm run check` | 0 錯誤 |
| 依賴弱點 | npm audit | `npm audit` | 0 個弱點 |
| GitHub CI | Actions | `deploy.yml`、`db-test.yml` | 通過 |

> 端對端與滲透測試會先重設本機資料庫並等待 API 就緒。

## 2. 資料庫測試（規格 §14）

| 項目 | 測試位置 | 結果 |
| --- | --- | --- |
| 新增人員 | 010 `a member without any known relationship can be added` | ✅ |
| 修改人員、版本遞增 | 010 `version increments on update` | ✅ |
| 建立多位直屬（多學長姐 / 多學弟妹） | 010 `one junior may have multiple seniors`、`one senior may have multiple juniors` | ✅ |
| 兩條邊不合併 | 010 `junior 甲三 has two distinct incoming edges` | ✅ |
| 跨家族關係阻擋 | 010 `cross-family relationship is rejected`（新增與修改） | ✅ |
| 重複關係阻擋 | 010 `duplicate relationship is rejected` | ✅ |
| 自我關係阻擋 | 010 `self relationship is rejected` | ✅ |
| 級別先後（同級 / 晚級）阻擋 | 010 `same-year…`、`a later year cannot be the senior` | ✅ |
| 循環偵測 | 010 `cycle check detects 甲一 -> 甲二 -> 甲三 -> 甲一` | ✅ |
| 停用人員不可建立關係 | 010 `relationship with an inactive member is rejected` | ✅ |
| 未知直屬允許 | 010 | ✅ |
| 軟刪除（隱藏人員與其關係、保留原始資料） | 010 soft delete 三項 | ✅ |
| 有關係時禁止改家族 / 改級別造成衝突 | 010 `MEMBER_FAMILY_HAS_RELATIONSHIPS`、`MEMBER_YEAR_CONFLICT` | ✅ |
| 操作紀錄只能新增 | 010 `admin_logs cannot be updated / deleted` | ✅ |
| 資料匯入（ref 與 id 參照、新家族） | 050 `valid import creates members` | ✅ |
| 匯入錯誤整批回滾 | 050 `failed import leaves no partial writes` | ✅ |
| 匯入：不存在的家族 / 人員 id | 050 三項 | ✅ |
| 重複匯入關係略過 | 050 `re-importing an existing relationship is skipped` | ✅ |
| 匯出完整備份 | 050 三項 | ✅ |

## 3. 權限測試

| 項目 | 測試位置 | 結果 |
| --- | --- | --- |
| 訪客可讀取公開資料 | 020、`test:security` | ✅ |
| 公開 view 只含白名單欄位 | 020 `columns_are`、`test:security` | ✅ |
| 未公開照片 / 介紹不回傳 | 020、`test:security` | ✅ |
| 未公開照片無法讀取（Storage） | 020 storage、`test:security` | ✅ |
| 訪客不能修改資料、不能呼叫 RPC | 020、`test:security` | ✅ |
| 未驗證帳號不能提出修改申請 | 030 `NOT_VERIFIED`、`test:security` | ✅ |
| 未驗證信箱不能認領 | 030 `EMAIL_NOT_CONFIRMED` | ✅ |
| 已驗證系友只能讀自己的資料列 | 030、`test:security` | ✅ |
| 系友不能直接修改正式資料 | 030、`test:security` | ✅ |
| 系友不能修改申請審核狀態 | 030、`test:security` | ✅ |
| 系友只看得到自己的申請 | 030 | ✅ |
| 只能申請與自己有關的直屬關係 | 030 `REQ_NOT_OWN_RELATIONSHIP` | ✅ |
| 只能使用自己上傳的照片、不能上傳到別人資料夾 | 030、`test:security` | ✅ |
| 一般使用者不能取得管理員權限（含竄改 user_metadata） | 030、040、`test:security` | ✅ |
| 最高管理員可以審核 | 040 | ✅ |
| 前端建置不含 secret / service_role 金鑰 | `test:security`（已以植入假金鑰驗證偵測有效） | ✅ |
| 前端管理頁擋下非管理員 | `admin.test.tsx`、`workflow.spec.ts` | ✅ |

## 4. 申請流程測試

| 項目 | 測試位置 | 結果 |
| --- | --- | --- |
| 送出個人資料修改 | 040、`portal.test.tsx`、`workflow.spec.ts` | ✅ |
| 送出新增直屬申請 | 040、`portal.test.tsx` | ✅ |
| 送出刪除直屬申請 | 040 | ✅ |
| 管理員核准（正式資料更新、審核紀錄） | 040、`admin.test.tsx`、`workflow.spec.ts` | ✅ |
| 管理員拒絕（必填備註、資料不變） | 040、`admin.test.tsx` | ✅ |
| 管理員退回補件、系友補件後重送 | 040 | ✅ |
| 重複審核阻擋 | 040 `REQ_NOT_PENDING` | ✅ |
| 原始資料已變更時避免覆蓋（個人資料、直屬關係） | 040 `REQ_STALE` ×2、`admin.test.tsx` 衝突警告 | ✅ |
| 核准失敗時完全不寫入（原子性） | 040 `a failed approval changes nothing` | ✅ |
| 審核紀錄正確（admin_logs 含審核者） | 040 | ✅ |
| 身分認領 → 核准 → 成為已驗證系友 → 解除綁定 | 040、`workflow.spec.ts` | ✅ |

## 5. 族譜測試

| 項目 | 測試位置 | 結果 |
| --- | --- | --- |
| 單一直屬 | `layout.test.ts` | ✅ |
| 多位直屬學長姐連到同一人（一人一節點、邊不合併） | `layout.test.ts`、`flow.test.ts` | ✅ |
| 多位學弟妹 | `layout.test.ts` | ✅ |
| 同級多人對齊同一列 | `layout.test.ts` | ✅ |
| 未知關係、孤立人物 | `layout.test.ts` | ✅ |
| 多世代與跨級連線 | `layout.test.ts` | ✅ |
| 缺漏級別壓縮為連續列 | `layout.test.ts` | ✅ |
| 同列無重疊 | 每個排版測試皆檢查 | ✅ |
| 上下直屬高亮 | `flow.test.ts`、`public.spec.ts` | ✅ |
| 搜尋定位、焦點模式、級別篩選 | `layout.test.ts`、`public.spec.ts` | ✅ |
| 大量節點（994 人，多個不相連群組） | `layout.test.ts` < 5 秒門檻 | ✅ |
| 手機 / 平板瀏覽（無水平捲動） | `public.spec.ts`（Pixel 7、Galaxy Tab S9） | ✅ |
| 無 CSP 違規 | `public.spec.ts` | ✅ |

## 6. 效能測試

以 `scripts/measure-tree.mjs` 在正式建置上量測，資料為 4 個家族、每家族 994 人、共 3,946 筆直屬關係：

| 情境 | 首次顯示 | 互動幀率 | 點選高亮 |
| --- | --- | --- | --- |
| 修正前（ELK partitioning） | 約 18 秒 | — | — |
| 桌機，完整家族 994 人 | 約 2.3 秒 | 約 53 fps | 約 0.4 秒 |
| 手機（Pixel 7 模擬），完整家族 | 約 2.0 秒 | 約 57 fps | 約 0.4 秒 |

說明與對策：

- 排版瓶頸在 ELK 的 partitioning（真實資料有許多不相連群組，耗時約 24 秒）；改以每人所屬級別列作為初始 y、使用 interactive layering，同樣保證同級對齊，耗時降為約 1 秒。
- 超過 300 人的家族預設只顯示最近 6 個級別並提示「顯示全部」，畫面可讀性與速度都更好；搜尋會涵蓋全家族。
- 公開 API 每次最多回傳 1,000 筆，族譜改為分頁讀取，避免大家族被截斷（已有單元測試）。
- 首屏 JS（gzip）由 258 KB 降至 235 KB（將 schema 驗證移出首屏）；族譜、管理後台、系友中心皆為延遲載入。

## 7. 本階段修正的問題

| 問題 | 修正 |
| --- | --- |
| 綁定帳號會改動 `members.version`，使已送出的申請被誤判為資料已變更 | 只有個人資料欄位變動才遞增版本 |
| 大家族超過 1,000 筆時會被 API 截斷 | 分頁讀取（族譜、管理後台直屬關係） |
| 管理後台直屬關係查詢以大量 id 組 URL | 改為伺服器端 inner join 篩選 |
| 千人家族排版 18–24 秒 | 改用 interactive layering（約 1 秒） |
| 寬族譜時級別標籤捲出畫面 | 改為固定在畫布左側的級別軸 |
| 驗證函式宣告 STABLE 卻可能拋出錯誤（db lint 警告） | 標為 VOLATILE，並在 CI 以 lint 警告為失敗 |
| 系友選擇器再次點擊會取消選取 | 選取後收合清單並提供明確的「清除」 |

## 8. 已知限制

- GitHub Pages 深層連結的 HTTP 狀態碼為 404（畫面正常），對搜尋引擎索引個人頁不利；本站不以 SEO 為目標。
- GitHub Pages 無法設定回應標頭，CSP 以 `<meta>` 提供（不支援 `frame-ancestors`）。
- Supabase 內建寄信額度低，正式上線需設定自訂 SMTP。
- 被拒絕或被取代的照片檔會留在 Storage，需定期於 Dashboard 清理。
- 正式環境（Supabase Cloud）的實測需在專案建立後依 [deployment.md](./deployment.md) 的上線檢查清單執行。
