import type { AdminLogRow } from '@/features/admin/admin-api'

/** Only the fields that changed between old and new, for a compact diff. */
export function changedFields(log: Pick<AdminLogRow, 'old_data' | 'new_data'>): string[] {
  const before = (log.old_data ?? {}) as Record<string, unknown>
  const after = (log.new_data ?? {}) as Record<string, unknown>
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...keys].filter(
    (k) =>
      !['updated_at', 'version', 'created_at'].includes(k) &&
      JSON.stringify(before[k]) !== JSON.stringify(after[k]),
  )
}
