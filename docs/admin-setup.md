# 最高管理員建立與授權

本系統的權限只來自資料庫 `public.user_roles`，不採信前端傳入的角色，也不使用使用者可自行修改的 `user_metadata`。
網站上**沒有任何介面或 API 可以取得 `super_admin`**，只能由系統管理者在 Supabase 後台以 SQL 授予。

## 1. 建立管理員帳號

1. 用預定的管理員信箱到網站「系友登入」，輸入信中的 6 位數驗證碼完成登入（第一次登入即完成註冊）。
2. 登入 [Supabase Dashboard](https://supabase.com/dashboard) → 選擇專案 → **SQL Editor**，執行：

```sql
-- 把信箱換成管理員的信箱
insert into public.user_roles (user_id, role)
select id, 'super_admin'
from auth.users
where email = 'admin@example.com'
on conflict (user_id) do update set role = 'super_admin';
```

3. 管理員重新整理網站，右上角選單會出現「管理後台」。

> SQL Editor 以專案擁有者身分執行，因此可以寫入 `user_roles`；一般使用者透過 API 寫入會被 RLS 與權限拒絕（已由 `supabase/tests/030_member_access.test.sql` 與 `npm run test:security` 驗證）。

## 2. 管理員同時也是系友

`super_admin` 已涵蓋系友的所有能力。若管理員也想在族譜中綁定自己的系友資料，可在「管理後台 → 帳號綁定」為自己的帳號按「綁定」，角色仍維持 `super_admin`。

## 3. 移轉或撤銷管理員

```sql
-- 撤銷：改回一般已驗證系友（若有綁定）或直接刪除角色
delete from public.user_roles
where user_id = (select id from auth.users where email = 'old-admin@example.com');

-- 授予新管理員：同第 1 節
```

第一階段只設定一位最高管理員；交接時請先授予新管理員、確認可登入後台，再撤銷舊管理員。

## 4. 檢查目前的管理員

```sql
select u.email, r.role, r.created_at
from public.user_roles r
join auth.users u on u.id = r.user_id
where r.role = 'super_admin';
```

所有角色變更都會自動寫入 `admin_logs`（`target_type = 'user_roles'`），可在「管理後台 → 操作紀錄」查看。

## 5. 安全注意事項

- **Service Role Key / Secret Key 絕對不可放進前端或 GitHub Variables。** 前端只使用 anon / publishable key；程式偵測到 secret key 會拒絕啟動（`src/lib/env.ts`）。
- 管理員信箱建議使用學校或系辦專用信箱，並開啟信箱的兩步驟驗證。
- 本系統沒有密碼；登入安全取決於管理員信箱的安全。
