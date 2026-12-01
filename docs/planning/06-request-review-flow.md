# 06. 申請與審核流程

## 6.1 帳號註冊與綁定

```mermaid
sequenceDiagram
  actor U as 使用者
  participant FE as Frontend
  participant AU as Supabase Auth
  participant DB as PostgreSQL
  actor A as 最高管理員

  U->>FE: 輸入 Email
  FE->>AU: signInWithOtp(email, emailRedirectTo)
  AU-->>U: 驗證信（OTP / Magic Link）
  U->>FE: 點擊連結 / 輸入 OTP
  FE->>AU: 交換 session（Email 已驗證）
  Note over FE: 狀態 = 已登入、未綁定
  U->>FE: 搜尋自己的系友資料並送出認領
  FE->>DB: rpc submit_binding_request(member_id, message)
  DB-->>FE: pending
  A->>FE: 帳號綁定管理 → 檢視申請
  A->>DB: rpc admin_bind_account(request_id)
  Note over DB: 單一交易：<br/>1. 建 member_account_bindings<br/>2. user_roles = verified_member<br/>3. 同步 members.auth_user_id<br/>4. 申請 approved<br/>5. admin_logs
  DB-->>U: 下次載入顯示「已驗證系友」
```

## 6.2 申請狀態機

```mermaid
stateDiagram-v2
  [*] --> pending: 系友送出 submit_*
  pending --> approved: 管理員核准（原子更新正式資料）
  pending --> rejected: 管理員拒絕
  pending --> needs_revision: 管理員退回補件
  needs_revision --> pending: 系友修改後重新送出 revise_*
  approved --> [*]
  rejected --> [*]
```

- `approved`、`rejected` 為終態，不可再變更。
- 只有 `pending` 可被審核（RPC 以 `SELECT ... FOR UPDATE` 鎖列後檢查）。

## 6.3 核准 RPC 原子流程

```mermaid
flowchart TD
  S([approve_member_change_request<br/>request_id, reviewer_note]) --> L["BEGIN（函式本身即單一交易）<br/>SELECT request FOR UPDATE"]
  L --> C1{"is_super_admin()?"}
  C1 -- 否 --> X1[RAISE 42501 權限不足]
  C1 -- 是 --> C2{"status = pending?"}
  C2 -- 否 --> X2[RAISE 已審核，阻擋重複執行]
  C2 -- 是 --> C3{"requester 仍綁定 member_id<br/>且仍為 verified_member?"}
  C3 -- 否 --> X3[RAISE 綁定已失效]
  C3 -- 是 --> C4["SELECT member FOR UPDATE"]
  C4 --> C5{"member.version =<br/>current_data.version?"}
  C5 -- 否 --> X4[RAISE 原始資料已變更<br/>前端提示管理員退回補件]
  C5 -- 是 --> C6{"資料驗證<br/>白名單欄位 / 屆別範圍 / 家族存在且啟用<br/>改家族時不得造成跨家族關係"}
  C6 -- 失敗 --> X5[RAISE 驗證錯誤]
  C6 -- 通過 --> U1[UPDATE members]
  U1 --> U2[UPDATE request<br/>status=approved, reviewer_id, reviewed_at, note]
  U2 --> U3[INSERT admin_logs old/new]
  U3 --> E([COMMIT])
```

任何 RAISE 都會讓整個交易回滾，不會出現「正式資料已更新但申請狀態未更新」。

### 直屬關係申請核准差異
| 類型 | 衝突檢查 | 正式資料操作 |
| --- | --- | --- |
| add | 同一對 (senior, junior) 尚不存在 | INSERT relationships（trigger 檢查家族、有效、循環） |
| update | `relationship.updated_at = current_data.updated_at` | UPDATE relationships（trigger 重新檢查） |
| delete | 關係仍存在且未被修改 | DELETE relationships |

## 6.4 照片申請

```mermaid
sequenceDiagram
  actor M as 系友
  participant ST as Storage
  participant DB as PostgreSQL
  participant EF as Edge Function photo-promote
  actor A as 管理員
  M->>ST: 上傳至 member-photos-pending/{uid}/{uuid}.webp
  M->>DB: submit_member_change_request(type=photo, photo_path)
  A->>EF: 核准（帶 admin JWT）
  EF->>DB: 以呼叫者 JWT 驗證 is_super_admin()
  EF->>ST: 複製到 member-photos/{member_id}/{uuid}.webp（service role）
  EF->>DB: rpc approve_member_change_request（寫入新 photo_url）
  Note over EF,DB: DB 失敗時 EF 刪除剛複製的檔案（補償）
```

## 6.5 審核中心呈現欄位

每筆申請顯示：申請人（綁定的系友姓名 + Email）、申請時間、申請類型、目前資料（申請當時快照）與**現在的正式資料**（若不同則標示衝突）、申請修改內容（逐欄 diff 標色）、申請原因、審核備註輸入框，以及「核准 / 拒絕 / 退回補件」按鈕。拒絕與退回補件時審核備註必填。
