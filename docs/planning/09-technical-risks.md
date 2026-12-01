# 09. 技術風險與解決方案

| # | 風險 | 影響 | 解決方案 |
| --- | --- | --- | --- |
| 1 | 並行交易各自通過循環檢查，合併後形成循環 | 資料完整性破壞 | trigger 內 `pg_advisory_xact_lock(家族)` 序列化同家族關係寫入；再做 recursive CTE 檢查 |
| 2 | ELK 依邊推層，與「依屆別對齊」衝突；孤立節點位置錯誤 | 世代順序錯誤 | partitioning 依屆別 rank + 後處理覆寫 y；排版純函式化並單元測試 |
| 3 | 大型家族排版卡頓 | 手機體驗差 | Web Worker、版面快取、焦點模式、`onlyRenderVisibleElements`、縮小時降級節點 |
| 4 | GitHub Pages 無 SPA fallback，深層連結重新整理 404 | 頁面無法分享 | build 後產生 404.html；router basename 與 Vite base 一致；Playwright 測試子路徑 |
| 5 | Magic Link 回跳網址錯誤（缺 repo 子路徑） | 無法登入 | `emailRedirectTo` 使用 `BASE_URL`；Supabase Redirect URLs 白名單；同時提供 OTP 輸入作為備援 |
| 6 | View 以 owner 權限執行，若寫錯會洩漏欄位 | 隱私外洩 | view 只投影白名單欄位；pgTAP 以 anon 身分查詢並斷言欄位集合；底層表 anon 無 SELECT |
| 7 | SECURITY DEFINER 函式被 search_path 劫持或被未授權角色呼叫 | 權限提升 | `SET search_path = ''`、全名引用、`REVOKE EXECUTE FROM PUBLIC`、函式首行檢查角色 |
| 8 | 公開 bucket 中未公開照片仍可透過 URL 取得 | 隱私外洩 | 不公開時檔案移至私有 bucket；檔名使用不可猜測 UUID |
| 9 | 審核時原始資料已被管理員修改，申請覆蓋新資料 | 資料遺失 | `members.version` / `relationships.updated_at` 樂觀鎖，不符即拒絕並提示 |
| 10 | Supabase 免費方案閒置 7 天會暫停專案 | 網站無法讀取資料 | 文件說明；可用 GitHub Actions 排程每日呼叫一次 `public_stats()` 保活；或升級方案 |
| 11 | Supabase 內建 SMTP 每小時寄信量極低 | 註冊高峰收不到信 | 正式上線設定自訂 SMTP（例如學校信箱或 Resend） |
| 12 | 照片審核需搬移 Storage 檔案，DB 交易無法涵蓋 Storage | 檔案與資料不一致 | Edge Function 先複製、再呼叫 RPC，RPC 失敗即刪除複本（補償）；定期清理孤兒檔 |
| 13 | CSV 匯入資料量大，單一 RPC 逾時或 payload 過大 | 匯入失敗 | 前端預檢後分家族送出；每批一交易；限制單批筆數並顯示進度 |
| 14 | 同名同姓系友 | 錯誤合併 / 綁定錯人 | 不以姓名作唯一鍵；匯入以 ID 或 (姓名, 屆別, 家族) 比對並以「警告」呈現；綁定由管理員人工確認 |
| 15 | 歷史資料不完整、屆別缺漏 | 無法排版 | student_year 必填但關係可空；缺漏屆別在屆別軸上顯示空列或壓縮（可設定） |
| 16 | 前端驗證與 DB 規則不同步 | 使用者送出才報錯 | 共用 zod schema；DB 錯誤碼對應友善訊息；DB 永遠為最終防線 |
| 17 | 管理員單點（只有一位） | 管理員離任無法交接 | 文件提供以 SQL 轉移 super_admin 的步驟；admin_logs 完整保留 |
