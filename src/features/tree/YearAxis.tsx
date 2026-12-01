import { useViewport } from '@xyflow/react'

import { NODE_HEIGHT, type YearRow } from '@/features/tree/layout/computeLayout'
import { formatYear } from '@/lib/format'

/**
 * 級 labels pinned to the left edge of the canvas. They follow vertical pan and
 * zoom, so the generation of every row stays visible on wide trees.
 */
export function YearAxis({ rows }: { rows: YearRow[] }) {
  const { y, zoom } = useViewport()
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 z-[5] w-16 bg-gradient-to-r from-background via-background/90 to-transparent"
    >
      {rows.map((row) => (
        <span
          key={row.year}
          className="absolute left-2 -translate-y-1/2 text-xs font-semibold whitespace-nowrap text-primary/80"
          style={{ top: y + (row.y + NODE_HEIGHT / 2) * zoom }}
        >
          {formatYear(row.year)}
        </span>
      ))}
    </div>
  )
}
