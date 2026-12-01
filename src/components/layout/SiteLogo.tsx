import { Link } from 'react-router'

import { SITE } from '@/config/site'
import { cn } from '@/lib/utils'

interface SiteLogoProps {
  className?: string
  /** Hide the text label on very small screens. */
  compact?: boolean
}

export function SiteLogo({ className, compact = false }: SiteLogoProps) {
  return (
    <Link
      to="/"
      className={cn('flex items-center gap-2 font-semibold text-primary', className)}
      aria-label={`${SITE.name} 首頁`}
    >
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="7" className="fill-primary" />
        {/* A small generational tree: one senior linked to two juniors. */}
        <g className="stroke-primary-foreground" strokeWidth="1.8" fill="none">
          <path d="M16 11v4M16 15l-6 5M16 15l6 5" />
        </g>
        <g className="fill-primary-foreground">
          <circle cx="16" cy="9" r="3" />
          <circle cx="10" cy="22" r="3" />
          <circle cx="22" cy="22" r="3" />
        </g>
      </svg>
      <span className={cn('text-lg tracking-tight', compact && 'hidden sm:inline')}>
        {SITE.name}
      </span>
    </Link>
  )
}
