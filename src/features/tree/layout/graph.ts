/**
 * Pure DAG helpers for the family tree. A member can have many seniors and many
 * juniors, so this is a directed acyclic graph, never a single-parent tree.
 */

export interface TreeNodeInput {
  id: string
  name: string
  studentYear: number
}

export interface TreeEdgeInput {
  /** relationships.id — every edge keeps its own identity, never merged. */
  id: string
  seniorId: string
  juniorId: string
}

export interface TreeGraph<N extends TreeNodeInput = TreeNodeInput> {
  nodes: N[]
  edges: TreeEdgeInput[]
}

interface Adjacency {
  up: Map<string, string[]>
  down: Map<string, string[]>
}

function buildAdjacency(edges: readonly TreeEdgeInput[]): Adjacency {
  const up = new Map<string, string[]>()
  const down = new Map<string, string[]>()
  for (const edge of edges) {
    up.set(edge.juniorId, [...(up.get(edge.juniorId) ?? []), edge.seniorId])
    down.set(edge.seniorId, [...(down.get(edge.seniorId) ?? []), edge.juniorId])
  }
  return { up, down }
}

/** Breadth-first walk returning id -> distance (start excluded). */
function walk(
  start: string,
  next: Map<string, string[]>,
  maxDepth = Number.POSITIVE_INFINITY,
): Map<string, number> {
  const seen = new Map<string, number>()
  let frontier = [start]
  let depth = 0
  while (frontier.length > 0 && depth < maxDepth) {
    depth += 1
    const upcoming: string[] = []
    for (const id of frontier) {
      for (const neighbour of next.get(id) ?? []) {
        if (neighbour === start || seen.has(neighbour)) continue
        seen.set(neighbour, depth)
        upcoming.push(neighbour)
      }
    }
    frontier = upcoming
  }
  return seen
}

export function ancestorsOf(id: string, edges: readonly TreeEdgeInput[]): Set<string> {
  return new Set(walk(id, buildAdjacency(edges).up).keys())
}

export function descendantsOf(id: string, edges: readonly TreeEdgeInput[]): Set<string> {
  return new Set(walk(id, buildAdjacency(edges).down).keys())
}

/** Edges on the senior chain above `id` and the junior chain below it. */
export function lineageEdges(
  id: string,
  edges: readonly TreeEdgeInput[],
): { ancestorEdges: Set<string>; descendantEdges: Set<string> } {
  const ancestors = ancestorsOf(id, edges)
  const descendants = descendantsOf(id, edges)
  const ancestorEdges = new Set<string>()
  const descendantEdges = new Set<string>()
  for (const edge of edges) {
    if ((edge.juniorId === id || ancestors.has(edge.juniorId)) && ancestors.has(edge.seniorId)) {
      ancestorEdges.add(edge.id)
    }
    if (
      (edge.seniorId === id || descendants.has(edge.seniorId)) &&
      descendants.has(edge.juniorId)
    ) {
      descendantEdges.add(edge.id)
    }
  }
  return { ancestorEdges, descendantEdges }
}

/** Keep `id` plus up to `depth` generations of seniors and juniors. */
export function focusSubgraph<N extends TreeNodeInput>(
  graph: TreeGraph<N>,
  id: string,
  depth: number,
): TreeGraph<N> {
  if (!graph.nodes.some((n) => n.id === id)) return graph
  const { up, down } = buildAdjacency(graph.edges)
  const keep = new Set<string>([id, ...walk(id, up, depth).keys(), ...walk(id, down, depth).keys()])
  return {
    nodes: graph.nodes.filter((n) => keep.has(n.id)),
    edges: graph.edges.filter((e) => keep.has(e.seniorId) && keep.has(e.juniorId)),
  }
}

/** Keep members whose 級 is within [from, to]; edges need both ends kept. */
export function filterByYears<N extends TreeNodeInput>(
  graph: TreeGraph<N>,
  from: number | null,
  to: number | null,
): TreeGraph<N> {
  if (from === null && to === null) return graph
  const keep = new Set(
    graph.nodes
      .filter(
        (n) => (from === null || n.studentYear >= from) && (to === null || n.studentYear <= to),
      )
      .map((n) => n.id),
  )
  return {
    nodes: graph.nodes.filter((n) => keep.has(n.id)),
    edges: graph.edges.filter((e) => keep.has(e.seniorId) && keep.has(e.juniorId)),
  }
}

/** Distinct 級 in ascending order; index = generation row. */
export function yearRanks(nodes: readonly TreeNodeInput[]): Map<number, number> {
  const years = [...new Set(nodes.map((n) => n.studentYear))].sort((a, b) => a - b)
  return new Map(years.map((year, index) => [year, index]))
}
