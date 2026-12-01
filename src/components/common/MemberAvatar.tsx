import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { initialOf } from '@/lib/format'
import { cn } from '@/lib/utils'

interface MemberAvatarProps {
  name: string
  /** Signed photo URL, or undefined to show the initial. */
  src?: string | undefined
  className?: string
}

export function MemberAvatar({ name, src, className }: MemberAvatarProps) {
  return (
    <Avatar className={cn('size-10', className)}>
      {src ? <AvatarImage src={src} alt={`${name} 的照片`} className="object-cover" /> : null}
      <AvatarFallback className="bg-secondary font-medium text-secondary-foreground">
        {initialOf(name)}
      </AvatarFallback>
    </Avatar>
  )
}
