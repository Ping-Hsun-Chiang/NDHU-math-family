# 管理員建立與授權

網站只有管理員需要登入；訪客不需要帳號。網站**不開放註冊**（`shouldCreateUser: false`，且 Supabase 關閉 sign-up），管理員帳號只能在 Supabase 後台建立，權限只來自資料庫 `public.admins` 表。

## 1. 建立管理員帳號

1. Supabase Dashboard → **Authentication → Users → Add user → Create new user**
   - Email：管理員信箱
   - 勾選 **Auto Confirm User**（密碼可隨意填，網站不使用密碼登入）
2. **SQL Editor** 執行：

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'admin@example.com'
on conflict do nothing;
```

3. 到網站頁尾點「管理員登入」，輸入信箱，用信中的 6 位數驗證碼登入，就會進入管理後台。

## 2. 新增第二位管理員 / 交接

重複第 1 節即可。交接時先新增新管理員並確認可登入，再移除舊管理員：

```sql
delete from public.admins
where user_id = (select id from auth.users where email = 'old-admin@example.com');
```

如果舊帳號也不再需要，可在 Authentication → Users 刪除。

## 3. 查看目前的管理員

```sql
select u.email, a.created_at
from public.admins a join auth.users u on u.id = a.user_id;
```

管理員的新增與移除都會寫入操作紀錄（`target_type = 'admins'`）。

## 4. 安全注意事項

- **Service Role Key / Secret Key 絕對不可放進前端或 GitHub Variables。** 前端只用 anon / publishable key，程式偵測到 secret key 會拒絕啟動。
- 一般人即使取得 anon key 也只能讀公開資料與送出留言，無法讀取留言或修改資料（已由 `npm run test:security` 驗證）。
- 登入安全取決於管理員信箱，建議開啟信箱的兩步驟驗證。
