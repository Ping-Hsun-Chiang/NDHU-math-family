# 留言寄信通知設定

訪客在「資料更正 / 留言」送出後，留言會存在資料庫，管理員可在「管理後台 → 留言」查看。
另外可以設定讓資料庫在收到留言時**自動寄信給管理員**。

寄信透過 [Resend](https://resend.com)（免費方案每月 3,000 封）：資料庫以 `pg_net` 直接呼叫 Resend API，不需要另外架伺服器。沒有設定時，留言照常保存，只是不寄信。

## 設定步驟

1. 到 <https://resend.com> 註冊並建立 API Key（權限選 Sending access）。
   - 未驗證網域時，Resend 只能寄到**你註冊 Resend 的那個信箱**，剛好適合寄給管理員自己。
2. Supabase Dashboard → **SQL Editor** 執行（把值換成你的）：

```sql
select vault.create_secret('re_xxxxxxxx', 'resend_api_key');
select vault.create_secret('你的信箱@example.com', 'feedback_notify_email');
select vault.create_secret('https://ping-hsun-chiang.github.io/NDHU-math-family/', 'site_url');
-- 選用：若已在 Resend 驗證網域，可自訂寄件者
-- select vault.create_secret('東華應數家族族譜 <noreply@你的網域>', 'feedback_from_email');
```

3. 到網站「資料更正」送一則測試留言，幾秒內應收到「族譜留言：…」的信。

金鑰以 Supabase Vault 加密保存，不會出現在網站或 GitHub。

## 修改或停用

```sql
-- 更換 API Key
update vault.secrets set secret = 're_新的key' where name = 'resend_api_key';
-- 停止寄信（留言仍會保存）
delete from vault.secrets where name = 'resend_api_key';
-- 查看最近的寄送結果
select status_code, content, created from net._http_response order by created desc limit 5;
```

## 防濫用

- 留言只能新增，訪客無法讀取任何留言。
- 全站 10 分鐘內超過 30 則留言時會暫停接受（`FEEDBACK_RATE_LIMIT`）。
- 表單有隱藏的機器人陷阱欄位。
