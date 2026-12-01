import { Badge } from '@/components/ui/badge'
import { type RequestStatus, STATUS_LABEL } from '@/lib/status'
import { cn } from '@/lib/utils'

const STATUS_CLASS: Record<RequestStatus, string> = {
  pending: 'border-amber-300 bg-amber-50 text-amber-800',
  approved: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  rejected: 'border-red-300 bg-red-50 text-red-800',
  needs_revision: 'border-sky-300 bg-sky-50 text-sky-800',
}

export function StatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn(STATUS_CLASS[status], className)}>
      {STATUS_LABEL[status]}
    </Badge>
  )
}
