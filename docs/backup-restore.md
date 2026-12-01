# 資料備份與還原

建議同時使用兩層備份：

| 層級 | 內容 | 適用情境 |
| --- | --- | --- |
| 網站內 JSON 備份 | 所有應用程式資料表（家族、系友、內部資料、直屬關係、權限、綁定、申請、操作紀錄） | 日常備份、誤刪資料後還原 |
| Supabase 資料庫備份 | 整個 PostgreSQL（含登入帳號 `auth.users`、Storage 中繼資料） | 專案層級災難復原 |

照片檔案存放在 Storage，不在 JSON 備份內（見第 4 節）。

## 1. 網站內備份（建議每月與每次大量匯入前）

1. 以最高管理員登入 →「管理後台 → 匯入匯出與備份」。
2. 按「完整備份（JSON）」，下載 `ndhu-math-family-backup-<時間>.json`。
3. 檔案包含內部資料（學號、聯絡信箱）與操作紀錄，**請存放在只有管理員能存取的位置**，不要上傳到公開的地方。

同一頁也可匯出 `members.csv`、`families.csv`、`relationships.csv`，方便用 Excel 檢視或修改後重新匯入。

## 2. 由 JSON 備份還原

```bash
# 只補回不存在的資料（不覆蓋現有資料）
node scripts/restore-backup.mjs ndhu-math-family-backup-xxxx.json > restore.sql

# 以備份完全取代目前的正式資料（會刪除備份之後新增的家族、系友與關係）
node scripts/restore-backup.mjs ndhu-math-family-backup-xxxx.json --replace > restore.sql
```

把 `restore.sql` 的內容貼到 Supabase Dashboard → **SQL Editor** 執行。腳本：

- 在單一交易中執行，失敗就整批回滾。
- 依相依順序還原：家族 → 系友 → 內部資料 → 直屬關係（仍經過同家族、級別先後、防循環的資料庫檢查）。
- 權限與帳號綁定只還原給目前仍存在的登入帳號；帳號不存在時，請待系友重新登入後於「帳號綁定」重新綁定。
- 最後顯示家族、系友、直屬關係的筆數供核對。
- `--replace` 會連帶刪除與被刪系友相關的申請紀錄。

已在本機驗證：匯出 → 清空正式資料 → 還原，筆數完全一致（4 家族／169 系友／157 直屬關係／1 筆綁定）；`--replace` 會移除備份後新增的資料。

## 3. Supabase 資料庫備份

- **Pro 以上方案**：Dashboard → Database → Backups 有每日自動備份，可直接還原（Pro 方案亦可啟用 PITR）。
- **免費方案**：沒有可下載的自動備份，請以 Supabase CLI 手動匯出：

```bash
npx supabase login
npx supabase link --project-ref <專案代號>
npx supabase db dump -f schema.sql                                  # 結構
npx supabase db dump -f data.sql --data-only                        # public 等 schema 的資料
npx supabase db dump -f auth.sql --data-only --schema auth          # 登入帳號
```

> 不要把資料庫連線字串或 dump 檔放在公開的 GitHub repository 或 Actions artifacts（公開 repository 的 artifacts 任何人都能下載）。

## 4. 照片

照片在私有 bucket `member-photos`。可於 Dashboard → Storage 下載，或以 Supabase CLI / S3 相容工具同步備份。還原時把檔案放回相同路徑即可（路徑記錄在 `members.photo_url`）。

## 5. 建議的備份節奏

| 時機 | 動作 |
| --- | --- |
| 每月 | 下載網站 JSON 備份 |
| 大量 CSV 匯入前 | 下載網站 JSON 備份 |
| 每學期 | 以 CLI 匯出完整資料庫（含 auth） |
| 管理員交接時 | 交付最新備份與本文件 |
