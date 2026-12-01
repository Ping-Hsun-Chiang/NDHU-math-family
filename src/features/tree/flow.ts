import { type Edge, MarkerType } from '@xyflow/react'

import { NODE_HEIGHT, type TreeLayout } from '@/features/tree/layout/computeLayout'
import { lineageEdges, type TreeEdgeInput, type TreeNodeInput } from '@/features/tree/layout/graph'
import type { HighlightState, MemberFlowNode, YearFlowNode } from '@/features/tree/nodes'

export interface FlowInput {
  nodes: (TreeNodeInput & { photoPath: string | null })[]
  edges: TreeEdgeInput[]
  layout: TreeLayout
  selectedId: string | null
  matchIds: ReadonlySet<string>
  photoUrls: Record<string, string> | undefined
}

export interface FlowElements {
  nodes: (MemberFlowNode | YearFlowNode)[]
  edges: Edge[]
}

const EDGE_COLOR = {
  none: 'var(--tree-edge)',
  ancestor: 'var(--tree-edge-ancestor)',
  descendant: 'var(--tree-edge-descendant)',
  dimmed: 'var(--tree-edge)',
}

/** Turns domain data + layout into React Flow nodes / edges with highlight states. */
export function buildFlowElements(input: FlowInput): FlowElements {
  const { nodes, edges, layout, selectedId, matchIds, photoUrls } = input
  const hasSelection = selectedId !== null && layout.nodes.has(selectedId)

  const ancestors = new Set<string>()
  const descendants = new Set<string>()
  let ancestorEdges = new Set<string>()
  let descendantEdges = new Set<string>()
  if (hasSelection) {
    const lineage = lineageEdges(selectedId, edges)
    ancestorEdges = lineage.ancestorEdges
    descendantEdges = lineage.descendantEdges
    for (const edge of edges) {
      if (ancestorEdges.has(edge.id)) ancestors.add(edge.seniorId)
      if (descendantEdges.has(edge.id)) descendants.add(edge.juniorId)
    }
  }

  const highlightOf = (id: string): HighlightState => {
    if (id === selectedId) return 'selected'
    if (ancestors.has(id)) return 'ancestor'
    if (descendants.has(id)) return 'descendant'
    if (matchIds.has(id)) return 'match'
    return hasSelection ? 'dimmed' : 'none'
  }

  const flowNodes: (MemberFlowNode | YearFlowNode)[] = []
  let minX = Number.POSITIVE_INFINITY
  for (const node of nodes) {
    const position = layout.nodes.get(node.id)
    if (!position) continue
    minX = Math.min(minX, position.x)
    flowNodes.push({
      id: node.id,
      type: 'member',
      position: { x: position.x, y: position.y },
      draggable: false,
      connectable: false,
      data: {
        name: node.name,
        studentYear: node.studentYear,
        photoUrl: node.photoPath ? photoUrls?.[node.photoPath] : undefined,
        highlight: highlightOf(node.id),
      },
    })
  }

  // Year labels on the left of each generation row.
  if (Number.isFinite(minX)) {
    for (const row of layout.rows) {
      flowNodes.push({
        id: `year-${row.year}`,
        type: 'year',
        position: { x: minX - 120, y: row.y },
        draggable: false,
        selectable: false,
        connectable: false,
        focusable: false,
        data: { year: row.year },
        style: { height: NODE_HEIGHT },
      })
    }
  }

  const flowEdges: Edge[] = edges
    .filter((e) => layout.nodes.has(e.seniorId) && layout.nodes.has(e.juniorId))
    .map((edge) => {
      const kind = ancestorEdges.has(edge.id)
        ? 'ancestor'
        : descendantEdges.has(edge.id)
          ? 'descendant'
          : hasSelection
            ? 'dimmed'
            : 'none'
      const color = EDGE_COLOR[kind]
      return {
        id: edge.id,
        source: edge.seniorId,
        target: edge.juniorId,
        type: 'smoothstep',
        focusable: false,
        animated: false,
        zIndex: kind === 'ancestor' || kind === 'descendant' ? 1 : 0,
        style: {
          stroke: color,
          strokeWidth: kind === 'ancestor' || kind === 'descendant' ? 2.5 : 1.5,
          opacity: kind === 'dimmed' ? 0.25 : 1,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      }
    })

  return { nodes: flowNodes, edges: flowEdges }
}
