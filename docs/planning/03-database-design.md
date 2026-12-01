# 03. 資料庫設計（ER Diagram 與資料表關聯）

## 3.1 ER Diagram

```mermaid
erDiagram
  AUTH_USERS ||--o| USER_ROLES : "has role"
  AUTH_USERS ||--o| MEMBER_ACCOUNT_BINDINGS : "bound to"
  MEMBERS ||--o| MEMBER_ACCOUNT_BINDINGS : "bound by"
  FAMILIES ||--o{ MEMBERS : contains
  MEMBERS ||--o| MEMBER_PRIVATE_INFO : "private data"
  MEMBERS ||--o{ RELATIONSHIPS : "senior_id"
  MEMBERS ||--o{ RELATIONSHIPS : "junior_id"
  MEMBERS ||--o{ MEMBER_CHANGE_REQUESTS : "target"
  AUTH_USERS ||--o{ MEMBER_CHANGE_REQUESTS : "requester"
  AUTH_USERS ||--o{ RELATIONSHIP_CHANGE_REQUESTS : "requester"
  RELATIONSHIPS |o--o{ RELATIONSHIP_CHANGE_REQUESTS : "relationship_id"
  AUTH_USERS ||--o{ ACCOUNT_BINDING_REQUESTS : "requester"
  MEMBERS ||--o{ ACCOUNT_BINDING_REQUESTS : "claimed member"
  AUTH_USERS ||--o{ ADMIN_LOGS : "admin_id"

  FAMILIES {
    uuid id PK
    text name UK
    text description
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }
  MEMBERS {
    uuid id PK
    text name
    smallint student_year
    uuid family_id FK
    uuid auth_user_id "synced from bindings"
    text photo_url
    text introduction
    boolean public_visibility
    boolean show_photo
    boolean show_introduction
    boolean is_active
    int version "optimistic lock"
    timestamptz created_at
    timestamptz updated_at
    timestamptz deleted_at
  }
  MEMBER_PRIVATE_INFO {
    uuid member_id PK,FK
    text student_number
    text contact_email
    text admin_note
    timestamptz updated_at
  }
  RELATIONSHIPS {
    uuid id PK
    uuid senior_id FK
    uuid junior_id FK
    text status "confirmed"
    timestamptz created_at
    timestamptz updated_at
  }
  USER_ROLES {
    uuid user_id PK,FK
    text role "super_admin | verified_member"
    timestamptz created_at
  }
  MEMBER_ACCOUNT_BINDINGS {
    uuid id PK
    uuid member_id FK,UK
    uuid user_id FK,UK
    timestamptz verified_at
    uuid verified_by FK
    timestamptz created_at
  }
  ACCOUNT_BINDING_REQUESTS {
    uuid id PK
    uuid requester_id FK
    uuid member_id FK
    text message
    text status
    uuid reviewer_id FK
    text reviewer_note
    timestamptz reviewed_at
    timestamptz created_at
    timestamptz updated_at
  }
  MEMBER_CHANGE_REQUESTS {
    uuid id PK
    uuid member_id FK
    uuid requester_id FK
    text request_type
    jsonb current_data
    jsonb proposed_data
    text reason
    text status
    uuid reviewer_id FK
    text reviewer_note
    timestamptz reviewed_at
    timestamptz created_at
    timestamptz updated_at
  }
  RELATIONSHIP_CHANGE_REQUESTS {
    uuid id PK
    uuid requester_id FK
    text request_type "add | update | delete"
    uuid relationship_id FK
    uuid senior_id FK
    uuid junior_id FK
    jsonb current_data
    text reason
    text status
    uuid reviewer_id FK
    text reviewer_note
    timestamptz reviewed_at
    timestamptz created_at
    timestamptz updated_at
  }
  ADMIN_LOGS {
    uuid id PK
    uuid admin_id FK
    text action
    text target_type
    uuid target_id
    jsonb old_data
    jsonb new_data
    timestamptz created_at
  }
```

## 3.2 資料表說明與約束

### families
- `name` UNIQUE、NOT NULL。
- 停用（`is_active = false`）後不出現在公開列表，但成員與關係保留。
- 刪除家族：`members.family_id` 為 `ON DELETE RESTRICT`，有成員的家族不可硬刪，需先移轉或改為停用。

### members
- `family_id` NOT NULL（每人必屬一家族；若需要「尚未分家」請見 Q 清單）。
- `student_year` NOT NULL，`CHECK (student_year BETWEEN 80 AND 200)`（以民國學年度為例，待確認）。
- `name` 不設 UNIQUE（同名同姓可能存在），重複偵測於匯入與新增時以 `(name, student_year, family_id)` 作警告。
- 軟刪除：`deleted_at` 非 NULL 即視為刪除，公開 view 與關係 trigger 皆排除。
- `version` 由 `BEFORE UPDATE` trigger 自動 +1；`updated_at` 同理。
- `auth_user_id` 由 bindings trigger 同步，所有 API 角色對此欄位無 UPDATE 權限（column privilege）。

### relationships
- `senior_id`、`junior_id` FK → `members(id)` `ON DELETE CASCADE`（硬刪才會觸發；正常流程是軟刪）。
- `CHECK (senior_id <> junior_id)`、`UNIQUE (senior_id, junior_id)`。
- `status` CHECK = `'confirmed'`（保留欄位以利未來擴充）。
- `BEFORE INSERT OR UPDATE` trigger `relationships_validate()`：
  1. `pg_advisory_xact_lock(hashtext(family_id))` 序列化同家族的關係寫入，避免兩筆並行交易各自通過循環檢查後合成循環。
  2. 雙方 `is_active AND deleted_at IS NULL`。
  3. 雙方 `family_id` 相同。
  4. 循環檢查：從 `NEW.junior_id` 沿 senior→junior 方向 recursive CTE 搜尋，若能到達 `NEW.senior_id` 則拒絕。
  5. （待確認 Q4）屆別順序：`senior.student_year < junior.student_year`。
- 人員改家族時（`members` `BEFORE UPDATE OF family_id`）：若仍有關係會變成跨家族則拒絕，要求管理員先處理關係。

### user_roles
- PK `user_id`（一人一個角色；super_admin 隱含所有 verified_member 能力）。
- `role` CHECK IN (`super_admin`, `verified_member`)。
- 所有 API 角色（anon / authenticated）無 INSERT / UPDATE / DELETE 權限；`super_admin` 只能由 SQL migration 外的手動指令（文件化）建立。

### member_account_bindings
- `UNIQUE (member_id)`、`UNIQUE (user_id)` → 一對一。
- 僅能經 `admin_bind_account()` / `admin_unbind_account()` RPC 寫入，RPC 同時處理 `user_roles` 與 `members.auth_user_id` 同步及 `admin_logs`。

### account_binding_requests（補充表）
- 已登入但未綁定的使用者可對一位「尚未被綁定」的成員提出認領。
- 同一使用者同時只能有一筆 pending（partial unique index）。

### member_change_requests
- `request_type`：`name` / `student_year` / `family` / `photo` / `introduction` / `visibility` / `multiple`。
- `current_data`：送出時由 RPC 從正式資料抓取（含 `version`），不信任前端。
- `proposed_data`：只允許白名單 key（`name`, `student_year`, `family_id`, `photo_path`, `introduction`, `public_visibility`, `show_photo`, `show_introduction`）。
- `status` CHECK IN (`pending`, `approved`, `rejected`, `needs_revision`)。
- `needs_revision` 時申請人可修改 `proposed_data` / `reason` 並重新送出（狀態回 pending）。

### relationship_change_requests
- `add`：`relationship_id` NULL，`senior_id`/`junior_id` 必填。
- `update`：`relationship_id` 必填，`senior_id`/`junior_id` 為修改後的值。
- `delete`：`relationship_id` 必填。
- 新增欄位 `current_data`（送出時的關係快照，含 `updated_at`）用於核准時的衝突偵測。

### admin_logs
- 只能 INSERT（由 RPC / trigger），任何角色皆不可 UPDATE / DELETE（append-only）。
- 正式資料表上設 `AFTER INSERT/UPDATE/DELETE` audit trigger，若操作者為管理員則自動記錄 old/new。

## 3.3 公開查詢介面

| 名稱 | 類型 | 回傳欄位 |
| --- | --- | --- |
| `public_families` | view | id, name, description, member_count, year_min, year_max |
| `public_members` | view | id, name, student_year, family_id, family_name, `CASE WHEN show_photo THEN photo_url END`, `CASE WHEN show_introduction THEN introduction END` |
| `public_relationships` | view | id, senior_id, junior_id（雙方皆公開、有效） |
| `public_stats()` | function | family_count, member_count, year_span, relationship_count |
| `public_latest_members(n)` | function | 最新加入的公開系友 |
| `public_family_graph(family_id)` | function | 該家族 nodes + edges（一次取回供排版） |

- View 以 owner 權限執行（非 `security_invoker`），底層表對 anon 不開放 SELECT，因此訪客只能看到 view 投影出的欄位。
- 未公開成員在族譜中的呈現方式待確認（Q1）。

## 3.4 索引

- `members (family_id, student_year) WHERE deleted_at IS NULL`
- `members USING gin (name gin_trgm_ops)`（姓名模糊搜尋）
- `relationships (junior_id)`（`senior_id` 已由 UNIQUE 前綴覆蓋）
- `member_change_requests (status, created_at)`、`(requester_id)`
- `relationship_change_requests (status, created_at)`、`(requester_id)`
- `admin_logs (created_at DESC)`、`(target_type, target_id)`
