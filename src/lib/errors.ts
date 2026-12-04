/**
 * Maps database error codes (raised as the exception `message`, see migrations)
 * to user-facing Traditional Chinese text. The database stays the source of
 * truth; this only translates its answer.
 */
const MESSAGES: Record<string, string> = {
  FORBIDDEN: '只有管理員可以執行此操作。',

  // Data rules
  MEMBER_FAMILY_HAS_RELATIONSHIPS:
    '此系友仍有直屬關係，請到此系友的編輯頁用「搬移家族」，會連同其下屬一起搬移。',
  MEMBER_NOT_FOUND: '找不到這位系友，可能已被刪除。',
  FAMILY_NOT_FOUND: '找不到這個家族。',
  MEMBER_YEAR_CONFLICT: '變更後的級別會使直屬學長姐不早於學弟妹。',
  REL_SELF: '不能將自己設為自己的直屬。',
  REL_MEMBER_NOT_FOUND: '直屬關係中的系友不存在。',
  REL_CROSS_FAMILY: '不允許跨家族建立直屬關係。',
  REL_YEAR_ORDER: '直屬學長姐的級別必須早於學弟妹，同級不能互為直屬。',
  REL_CYCLE: '此直屬關係會形成循環。',
  LOG_IMMUTABLE: '操作紀錄不可修改或刪除。',

  // Feedback
  FEEDBACK_RATE_LIMIT: '目前留言太多，請稍後再試。',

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
