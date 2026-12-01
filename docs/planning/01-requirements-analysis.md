# 01. 需求分析

## 1.1 產品定位

國立東華大學應用數學系「家族族譜暨系友傳承平台」，將歷屆學生的家族歸屬與直屬關係數位化，提供：

- 任何人免登入瀏覽公開族譜。
- 系友透過「申請 → 最高管理員審核」更新正式資料。
- 以傳統世代樹狀圖（學長姐在上、學弟妹在下）呈現 DAG 結構的直屬關係。

## 1.2 已確認且不可變更的需求

| # | 需求 | 實作對應 |
| --- | --- | --- |
| R1 | 任何人可瀏覽公開族譜，不需登入 | `anon` 角色可讀取 public views / RPC |
| R2 | 系友提出申請，由最高管理員審核後才更新正式資料 | request tables + `SECURITY DEFINER` 審核 RPC，正式資料表對非管理員不開放寫入 |
| R3 | 傳統世代樹狀圖，學長姐在上 | React Flow + ELK layered（方向 DOWN）+ 依屆別強制對齊列 |

## 1.3 核心資料規則

| 規則 | 落實層級 |
| --- | --- |
| 一人可有多位直屬學長姐 / 學弟妹（多對多） | `relationships(senior_id, junior_id)` 邊表 |
| 不允許跨家族直屬 | DB trigger + 前端表單驗證 |
| 未知直屬可留白 | 關係為獨立表，人員不需任何關係即可存在 |
| 每人只有一個正式節點 | 節點 = `members.id`，邊 = `relationships.id`，不複製節點 |
| 多位直屬可連到同一人 | DAG 結構，非單親樹 |
| 不因關係不完整阻擋新增人員 | `members` 無任何關係相關 NOT NULL 欄位 |
| 公開資料須考慮同意與隱私 | public view 只投影允許欄位 + 個人可見度設定 |
| 不允許循環 | DB trigger 以 recursive CTE 檢查，交易內加 advisory lock |
| 不允許自我關係 / 重複關係 | `CHECK (senior_id <> junior_id)`、`UNIQUE (senior_id, junior_id)` |
| 只允許有效人員建立關係 | trigger 檢查 `is_active AND deleted_at IS NULL` |

## 1.4 角色與能力

| 能力 | Guest | 已登入未驗證 (authenticated) | Verified Member | Super Admin |
| --- | :-: | :-: | :-: | :-: |
| 瀏覽公開首頁 / 家族 / 族譜 / 系友 | ✅ | ✅ | ✅ | ✅ |
| 查看未公開照片 / 介紹及內部資料 | ❌ | ❌ | 僅自己（不含內部資料） | ✅ |
| 申請綁定系友身分 | ❌ | ✅ | — | — |
| 提出個人資料修改申請 | ❌ | ❌ | 僅自己 | ✅（可直接改） |
| 提出直屬關係申請 | ❌ | ❌ | ✅ | ✅（可直接改） |
| 查看申請紀錄 | ❌ | 僅自己的綁定申請 | 僅自己 | 全部 |
| 修改正式資料 | ❌ | ❌ | ❌ | ✅ |
| 審核 / 綁定帳號 / 匯入匯出 / 備份 / 查看紀錄 | ❌ | ❌ | ❌ | ✅ |

> 「已登入未驗證」是註冊完成但尚未經管理員綁定的狀態，規格未明列為角色，但流程上必然存在（見決策 Q3）。

## 1.5 功能模組

1. **公開瀏覽**：Home（統計來自 DB）、Families、Family Tree、Member Directory、Member Profile。
2. **身分驗證**：Supabase Auth Email OTP / Magic Link，需完成 Email 驗證。
3. **帳號綁定**：使用者提出「認領申請」→ 管理員確認 → 寫入 `member_account_bindings` + `user_roles(verified_member)`。
4. **申請系統**：個人資料申請、直屬關係申請；狀態 pending / approved / rejected / needs_revision。
5. **審核中心**：原子性核准 RPC，含樂觀鎖（比對申請當時的原始資料）。
6. **管理後台**：人員 / 家族 / 關係 CRUD、帳號綁定、CSV 匯入匯出、操作紀錄、備份。
7. **部署**：GitHub Actions → GitHub Pages（Repository 子路徑）。

## 1.6 非功能需求

| 類別 | 要求 |
| --- | --- |
| 安全 | 權限全部由 DB（RLS + SECURITY DEFINER function）控管；角色來自 `user_roles`，不信任前端與 `user_metadata`；Service Role Key 不進前端 |
| 隱私 | 學號、電話、私人 Email、證件不公開；未公開欄位不經由任何 API 回傳給訪客 |
| 一致性 | 核准、匯入皆為單一交易；申請不可重複執行 |
| 效能 | 族譜依家族載入、Web Worker 跑 ELK、焦點模式（只顯示選定人物 ±N 代）、版面快取 |
| 可用性 | RWD（手機 / 平板 / 桌機）、族譜觸控縮放拖曳 |
| 可維護性 | TypeScript strict、由 Supabase 產生 DB types、migration 版本化、pgTAP + Vitest + Playwright 測試 |
| 部署 | 支援 `/<repo>/` 子路徑、SPA 深層連結重新整理不 404 |

## 1.7 規格補充（我方提出的設計，不改變既有規則）

以下為落實規格所需的補充設計，若不同意請告知：

1. **`account_binding_requests` 表**：規格要求「未驗證帳號不能任意認領」，但沒有定義使用者如何表達「我是誰」。新增此表讓已登入使用者送出認領申請，由管理員核准後才建立綁定。
2. **`member_private_info` 表（僅管理員可讀）**：規格要求「公開欄位與內部管理欄位分離」。內部欄位（學號、聯絡 Email、備註）獨立存放，公開 view 物理上無法碰到。若系上不打算儲存任何私人資料，此表可只保留 `admin_note`。
3. **照片與介紹的個別公開開關**：規格「選擇性公開：個人照片、個人介紹」，在 `members` 增加 `show_photo`、`show_introduction` 布林欄位。依決策 Q1，不設整體不公開，移除 `public_visibility`。
4. **`members.version` 欄位**：整數，每次更新 +1，用於審核時的樂觀鎖檢查（規格 7.5 第 5 點）。
5. **`members.auth_user_id` 與綁定表並存**：保留規格欄位，但以 `member_account_bindings` 為唯一真實來源，由 trigger 同步 `auth_user_id`，前端不可寫。
6. **照片使用單一私有 Storage bucket + 簽章網址**：`member-photos` 為私有 bucket，路徑為 `{上傳者 user id}/{隨機檔名}`。Storage RLS 只允許訪客為「目前正式照片且本人選擇公開」的檔案產生簽章網址；待審或未公開的照片任何訪客都取不到。核准只需更新 `members.photo_url`，不必搬移檔案，也不需要 Edge Function。

## 1.8 已確認決策

請見 [10-open-questions.md](./10-open-questions.md)。
