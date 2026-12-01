import { initialOf } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Initial-letter avatar (the platform stores no photos). */
export function MemberAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-medium text-secondary-foreground',
        className,
      )}
    >
      {initialOf(name)}
    </span>
  )
}
