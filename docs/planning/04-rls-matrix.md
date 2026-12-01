# 04. RLS 權限矩陣

圖例：✅ 允許　❌ 拒絕　🔒 僅限自己的資料　⚙️ 僅能透過 RPC（直接 DML 拒絕）

角色定義：
- **anon**：未登入訪客。
- **auth**：已登入、尚未綁定（`authenticated` 且非 verified / admin）。
- **member**：`is_verified_member()` 為真。
- **admin**：`is_super_admin()` 為真。

## 4.1 正式資料表

| 資料表 | 操作 | anon | auth | member | admin |
| --- | --- | :-: | :-: | :-: | :-: |
| families | SELECT | ❌（走 view） | ❌ | ❌ | ✅ |
| | INSERT / UPDATE / DELETE | ❌ | ❌ | ❌ | ✅ |
| members | SELECT | ❌（走 view） | ❌ | 🔒 自己那一列 | ✅ |
| | INSERT / UPDATE / DELETE | ❌ | ❌ | ❌ | ✅ |
| member_private_info | 全部 | ❌ | ❌ | ❌ | ✅ |
| relationships | SELECT | ❌（走 view） | ❌ | ❌ | ✅ |
| | INSERT / UPDATE / DELETE | ❌ | ❌ | ❌ | ✅（trigger 仍驗證） |

## 4.2 權限與綁定

| 資料表 | 操作 | anon | auth | member | admin |
| --- | --- | :-: | :-: | :-: | :-: |
| user_roles | SELECT | ❌ | 🔒 | 🔒 | ✅ |
| | INSERT / UPDATE / DELETE | ❌ | ❌ | ❌ | ⚙️ `admin_bind_account` 僅能授予 verified_member；super_admin 只能 SQL 手動建立 |
| member_account_bindings | SELECT | ❌ | 🔒 | 🔒 | ✅ |
| | INSERT / UPDATE / DELETE | ❌ | ❌ | ❌ | ⚙️ |
| account_binding_requests | SELECT | ❌ | 🔒 | 🔒 | ✅ |
| | INSERT | ❌ | ⚙️ 🔒 | ❌（已綁定） | — |
| | UPDATE | ❌ | ⚙️ 🔒 僅 needs_revision 時補件 | ❌ | ⚙️ 審核 |

## 4.3 申請表

| 資料表 | 操作 | anon | auth | member | admin |
| --- | --- | :-: | :-: | :-: | :-: |
| member_change_requests | SELECT | ❌ | ❌ | 🔒 requester_id = uid | ✅ |
| | INSERT | ❌ | ❌ | ⚙️ 🔒 member_id = current_member_id() | ⚙️ |
| | UPDATE | ❌ | ❌ | ⚙️ 🔒 僅 needs_revision → pending，且只能改 proposed_data / reason | ⚙️ 審核 |
| | DELETE | ❌ | ❌ | ❌（不提供撤回） | ❌ |
| relationship_change_requests | SELECT | ❌ | ❌ | 🔒 | ✅ |
| | INSERT | ❌ | ❌ | ⚙️ | ⚙️ |
| | UPDATE | ❌ | ❌ | ⚙️ 🔒 補件 | ⚙️ 審核 |
| | DELETE | ❌ | ❌ | ❌ | ❌ |

> 申請表一律 ⚙️：RLS 對 authenticated 不開放直接 INSERT / UPDATE，由 `submit_*` / `revise_*` RPC 寫入，RPC 內自行抓 `current_data`、設定 `status = 'pending'`、`requester_id = auth.uid()`，避免使用者自填 status / reviewer 欄位。

## 4.4 紀錄

| 資料表 | 操作 | anon | auth | member | admin |
| --- | --- | :-: | :-: | :-: | :-: |
| admin_logs | SELECT | ❌ | ❌ | ❌ | ✅ |
| | INSERT | ❌ | ❌ | ❌ | ⚙️（trigger / RPC） |
| | UPDATE / DELETE | ❌ | ❌ | ❌ | ❌（append-only） |

## 4.5 公開介面

| 物件 | anon | auth | member | admin |
| --- | :-: | :-: | :-: | :-: |
| public_families / public_members / public_relationships (view) | ✅ | ✅ | ✅ | ✅ |
| public_stats / public_latest_members / public_family_graph (fn) | ✅ | ✅ | ✅ | ✅ |

## 4.6 RPC 權限

| RPC | 呼叫者 | 函式內檢查 |
| --- | --- | --- |
| `submit_binding_request(member_id, message)` | auth | 未綁定、目標成員未綁定、無其他 pending |
| `submit_member_change_request(...)` | member | `member_id = current_member_id()`、白名單欄位 |
| `submit_relationship_change_request(...)` | member | 申請人綁定的 member 必須為 senior 或 junior、雙方有效、同家族、級別先後、預檢不成環（核准時再檢） |
| `revise_*_request(id, ...)` | member | 本人、狀態為 needs_revision |
| `approve_* / reject_* / request_revision_*` | admin | `is_super_admin()`、狀態為 pending（`FOR UPDATE` 鎖列） |
| `admin_bind_account / admin_unbind_account` | admin | 一對一約束 |
| `admin_import_batch(jsonb)` | admin | 全部驗證後單交易寫入 |
| `admin_export_backup()` | admin | — |

所有 RPC：`SECURITY DEFINER`、`SET search_path = ''`、`REVOKE EXECUTE FROM PUBLIC` 後再對 `authenticated` GRANT；admin RPC 第一行即 `IF NOT is_super_admin() THEN RAISE ...`。

## 4.7 Storage

單一私有 bucket `member-photos`（限 JPEG / PNG / WebP、≤ 2 MB），一律透過簽章網址讀取。

| 操作 | anon | auth | member | admin |
| --- | :-: | :-: | :-: | :-: |
| 讀取（產生簽章網址）：目前正式照片且 `show_photo = true` | ✅ | ✅ | ✅ | ✅ |
| 讀取自己上傳的檔案（預覽待審照片） | ❌ | 🔒 | 🔒 | ✅ |
| 上傳 | ❌ | ❌ | 🔒 僅 `/{uid}/` 路徑 | ✅ |
| 刪除 | ❌ | ❌ | 🔒 自己上傳且非目前正式照片 | ✅ |

取消公開照片後，新的簽章網址立即無法產生（已發出的網址在 1 小時內失效）（決策 Q6）。
