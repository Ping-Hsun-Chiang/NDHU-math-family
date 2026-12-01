import { Handle, type Node, type NodeProps, Position, useViewportStore } from '@xyflow/react'
import { memo } from 'react'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { NODE_HEIGHT, NODE_WIDTH } from '@/features/tree/layout/computeLayout'
import { formatYear } from '@/lib/format'
import { cn } from '@/lib/utils'

export type HighlightState = 'none' | 'selected' | 'ancestor' | 'descendant' | 'dimmed' | 'match'

// React Flow node data must be a `type` (interfaces lack the index signature it requires).
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type MemberNodeData = {
  name: string
  studentYear: number
  photoUrl: string | undefined
  highlight: HighlightState
}

export type MemberFlowNode = Node<MemberNodeData, 'member'>

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type YearNodeData = { year: number }
export type YearFlowNode = Node<YearNodeData, 'year'>

/** Below this zoom level nodes drop photos and secondary text to stay fast. */
const DETAIL_ZOOM = 0.45

const HIGHLIGHT_CLASS: Record<HighlightState, string> = {
  none: 'border-border bg-card',
  selected: 'border-primary bg-primary text-primary-foreground ring-4 ring-primary/25',
  ancestor: 'border-tree-edge-ancestor bg-secondary',
  descendant: 'border-tree-edge-descendant bg-accent',
  dimmed: 'border-border bg-card opacity-35',
  match: 'border-primary bg-card ring-4 ring-ring/60',
}

export const MemberNode = memo(function MemberNode({ data }: NodeProps<MemberFlowNode>) {
  // Boolean selector: re-renders only when crossing the threshold, not on every zoom tick.
  const detailed = useViewportStore((s) => s.transform[2] >= DETAIL_ZOOM)
  const selected = data.highlight === 'selected'

  return (
    <div
      className={cn(
        'flex items-center gap-2.5 rounded-lg border-2 px-3 shadow-sm transition-[opacity,background-color]',
        HIGHLIGHT_CLASS[data.highlight],
      )}
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      title={`${data.name}（${formatYear(data.studentYear)}）`}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="!opacity-0" />
      {detailed ? (
        <MemberAvatar name={data.name} src={data.photoUrl} className="size-9 shrink-0" />
      ) : null}
      <div className="min-w-0">
        <p className={cn('truncate font-medium', detailed ? 'text-sm' : 'text-lg')}>{data.name}</p>
        {detailed ? (
          <p
            className={cn(
              'text-xs',
              selected ? 'text-primary-foreground/80' : 'text-muted-foreground',
            )}
          >
            {formatYear(data.studentYear)}
          </p>
        ) : null}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="!opacity-0"
      />
    </div>
  )
})

export const YearNode = memo(function YearNode({ data }: NodeProps<YearFlowNode>) {
  return (
    <div
      className="flex items-center justify-end pr-4 text-sm font-semibold text-primary/70"
      style={{ width: 96, height: NODE_HEIGHT }}
    >
      {formatYear(data.year)}
    </div>
  )
})
