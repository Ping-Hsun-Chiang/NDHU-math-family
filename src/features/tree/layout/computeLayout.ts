import type { ElkNode, LayoutOptions } from 'elkjs/lib/elk-api'

import { type TreeGraph, type TreeNodeInput, yearRanks } from '@/features/tree/layout/graph'

export const NODE_WIDTH = 168
export const NODE_HEIGHT = 64
export const ROW_GAP = 72
export const ROW_HEIGHT = NODE_HEIGHT + ROW_GAP
export const MIN_COLUMN_GAP = 24

export interface PositionedNode {
  id: string
  x: number
  y: number
  rank: number
}

export interface YearRow {
  year: number
  rank: number
  y: number
}

export interface TreeLayout {
  nodes: Map<string, PositionedNode>
  rows: YearRow[]
  width: number
  height: number
}

/** Anything that can run an ELK layout (main-thread ELK in tests, worker ELK in the app). */
export interface ElkEngine {
  layout(graph: ElkNode): Promise<ElkNode>
}

const ROOT_OPTIONS: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  // Partitions force every node of an earlier 級 above every node of a later 級,
  // even when relationships are missing.
  'elk.partitioning.activate': 'true',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.spacing.nodeNode': String(MIN_COLUMN_GAP),
  'elk.layered.spacing.nodeNodeBetweenLayers': String(ROW_GAP),
  // Keep ELK's default of laying out disconnected groups separately: turning it
  // off makes 1,000-member families ~25x slower (measured: 22 s vs 0.9 s).
}

/**
 * Lays out the generational tree.
 *
 * 1. ELK (layered, partitioned by 級 rank) decides the horizontal order that
 *    minimises edge crossings.
 * 2. The vertical position is then fixed by 級 rank alone, so everyone of the
 *    same 級 sits on the same row regardless of how complete relationships are.
 * 3. Rows are swept left-to-right to remove any horizontal overlap.
 */
export async function computeLayout(graph: TreeGraph, engine: ElkEngine): Promise<TreeLayout> {
  const ranks = yearRanks(graph.nodes)
  const rows: YearRow[] = [...ranks.entries()].map(([year, rank]) => ({
    year,
    rank,
    y: rank * ROW_HEIGHT,
  }))

  if (graph.nodes.length === 0) {
    return { nodes: new Map(), rows, width: 0, height: 0 }
  }

  // Stable model order: by 級, then name, so repeated layouts look the same.
  const ordered: TreeNodeInput[] = [...graph.nodes].sort(
    (a, b) => a.studentYear - b.studentYear || a.name.localeCompare(b.name, 'zh-Hant'),
  )
  const nodeIds = new Set(ordered.map((n) => n.id))

  const elkGraph: ElkNode = {
    id: 'root',
    layoutOptions: ROOT_OPTIONS,
    children: ordered.map((node) => ({
      id: node.id,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      layoutOptions: {
        'elk.partitioning.partition': String(ranks.get(node.studentYear) ?? 0),
      },
    })),
    edges: graph.edges
      .filter((e) => nodeIds.has(e.seniorId) && nodeIds.has(e.juniorId))
      .map((edge) => ({ id: edge.id, sources: [edge.seniorId], targets: [edge.juniorId] })),
  }

  const result = await engine.layout(elkGraph)
  const elkX = new Map((result.children ?? []).map((child) => [child.id, child.x ?? 0]))

  // Group by row and resolve overlaps keeping ELK's left-to-right order.
  const byRank = new Map<number, { id: string; x: number }[]>()
  for (const node of ordered) {
    const rank = ranks.get(node.studentYear) ?? 0
    const list = byRank.get(rank) ?? []
    list.push({ id: node.id, x: elkX.get(node.id) ?? 0 })
    byRank.set(rank, list)
  }

  const positioned = new Map<string, PositionedNode>()
  let maxRight = 0
  for (const [rank, list] of byRank) {
    list.sort((a, b) => a.x - b.x)
    let cursor = Number.NEGATIVE_INFINITY
    for (const item of list) {
      const x = Math.max(item.x, cursor)
      positioned.set(item.id, { id: item.id, x, y: rank * ROW_HEIGHT, rank })
      cursor = x + NODE_WIDTH + MIN_COLUMN_GAP
      maxRight = Math.max(maxRight, x + NODE_WIDTH)
    }
  }

  return {
    nodes: positioned,
    rows,
    width: maxRight,
    height: rows.length * ROW_HEIGHT - ROW_GAP,
  }
}
