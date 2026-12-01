/**
 * Maps database error codes (raised as the exception `message`, see migrations)
 * to user-facing Traditional Chinese text. The database stays the source of
 * truth; this only translates its answer.
 */
const MESSAGES: Record<string, string> = {
  // Auth / permission
  NOT_AUTHENTICATED: '請先登入。',
  NOT_VERIFIED: '帳號尚未通過系友身分驗證，暫時無法提出申請。',
  EMAIL_NOT_CONFIRMED: '請先完成電子郵件驗證。',
  FORBIDDEN: '只有最高管理員可以執行此操作。',

  // Binding
  ACCOUNT_ALREADY_BOUND: '此帳號已綁定系友資料。',
  MEMBER_ALREADY_BOUND: '此系友已綁定其他帳號，如有疑問請聯絡管理員。',
  MEMBER_NOT_FOUND: '找不到指定的系友。',
  BINDING_NOT_FOUND: '此系友沒有綁定帳號。',

  // Requests
  REQ_INVALID_PAYLOAD: '申請內容格式錯誤。',
  REQ_FIELD_NOT_ALLOWED: '包含不允許修改的欄位。',
  REQ_INVALID_VALUE: '輸入的資料格式不正確。',
  REQ_NO_CHANGES: '申請內容與目前資料相同。',
  REQ_ALREADY_OPEN: '已有一筆相同的申請尚未完成。',
  REQ_NOT_FOUND: '找不到這筆申請。',
  REQ_NOT_REVISABLE: '只有「退回補件」的申請可以修改。',
  REQ_NOT_PENDING: '這筆申請已審核過，不可重複審核。',
  REQ_BINDING_INVALID: '申請人已不再綁定相關系友，無法核准。',
  REQ_STALE: '資料在申請後已被修改，請退回補件讓申請人重新確認。',
  REQ_NOT_OWN_RELATIONSHIP: '只能申請與自己有關的直屬關係。',
  REQ_PHOTO_NOT_OWNED: '只能使用自己上傳的照片。',
  REQ_PHOTO_NOT_FOUND: '找不到上傳的照片，請重新上傳。',
  REVIEW_NOTE_REQUIRED: '拒絕或退回補件時必須填寫審核備註。',
  REVIEW_INVALID_DECISION: '審核結果錯誤。',

  // Data rules
  FAMILY_NOT_FOUND: '指定的家族不存在或已停用。',
  MEMBER_INACTIVE: '此系友資料已停用或刪除。',
  MEMBER_FAMILY_HAS_RELATIONSHIPS: '此系友仍有直屬關係，請先移除這些關係再變更家族。',
  MEMBER_YEAR_CONFLICT: '變更後的級別會使直屬學長姐不早於學弟妹。',
  REL_SELF: '不能將自己設為自己的直屬。',
  REL_MEMBER_NOT_FOUND: '直屬關係中的系友不存在。',
  REL_MEMBER_INACTIVE: '只能為有效的系友建立直屬關係。',
  REL_CROSS_FAMILY: '不允許跨家族建立直屬關係。',
  REL_YEAR_ORDER: '直屬學長姐的級別必須早於學弟妹，同級不能互為直屬。',
  REL_CYCLE: '此直屬關係會形成循環。',
  REL_DUPLICATE: '這筆直屬關係已經存在。',
  REL_NOT_FOUND: '找不到這筆直屬關係。',
  LOG_IMMUTABLE: '操作紀錄不可修改或刪除。',

  // Import
  IMPORT_INVALID: '匯入資料驗證失敗。',
}

/** PostgreSQL SQLSTATE codes that have a generic meaning for users. */
const SQLSTATE_MESSAGES: Record<string, string> = {
  '23505': '資料重複，可能已經存在。',
  '23503': '關聯的資料不存在。',
  '42501': '沒有權限執行此操作。',
}

export interface AppErrorLike {
  message?: string
  code?: string
  details?: string | null
}

function isErrorLike(value: unknown): value is AppErrorLike {
  return typeof value === 'object' && value !== null && 'message' in value
}

/** Returns the stable error code raised by the database, if any. */
export function getErrorCode(error: unknown): string | null {
  if (!isErrorLike(error) || typeof error.message !== 'string') return null
  return error.message in MESSAGES ? error.message : null
}

/** Converts any thrown value into a message suitable for a toast or form. */
export function toUserMessage(error: unknown, fallback = '發生錯誤，請稍後再試。'): string {
  if (!isErrorLike(error)) return fallback
  const code = getErrorCode(error)
  // Import errors carry the exact file / row / reason in `details`.
  if (code === 'IMPORT_INVALID' && typeof error.details === 'string' && error.details) {
    return `匯入失敗，資料未寫入：${error.details}`
  }
  if (code) return MESSAGES[code] ?? fallback
  if (typeof error.code === 'string' && error.code in SQLSTATE_MESSAGES) {
    return SQLSTATE_MESSAGES[error.code] ?? fallback
  }
  return fallback
}
