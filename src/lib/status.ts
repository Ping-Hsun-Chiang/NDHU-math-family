import type { Database } from '@/lib/database.types'

export type RequestStatus = Database['public']['Enums']['request_status']

export const STATUS_LABEL: Record<RequestStatus, string> = {
  pending: '待審核',
  approved: '審核通過',
  rejected: '已拒絕',
  needs_revision: '退回補件',
}
