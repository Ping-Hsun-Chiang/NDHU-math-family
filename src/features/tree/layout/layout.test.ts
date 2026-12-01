import ELK from 'elkjs/lib/elk.bundled.js'
import { describe, expect, it } from 'vitest'

import {
  computeLayout,
  MIN_COLUMN_GAP,
  NODE_WIDTH,
  ROW_HEIGHT,
  type TreeLayout,
} from '@/features/tree/layout/computeLayout'
import {
  ancestorsOf,
  descendantsOf,
  filterByYears,
  focusSubgraph,
  lineageEdges,
  type TreeEdgeInput,
  type TreeGraph,
  type TreeNodeInput,
  yearRanks,
} from '@/features/tree/layout/graph'

const elk = new ELK()

const n = (id: string, studentYear: number): TreeNodeInput => ({ id, name: id, studentYear })
const e = (seniorId: string, juniorId: string): TreeEdgeInput => ({
  id: `${seniorId}->${juniorId}`,
  seniorId,
  juniorId,
})

function expectNoOverlap(layout: TreeLayout) {
  const rows = new Map<number, number[]>()
  for (const node of layout.nodes.values()) {
    rows.set(node.y, [...(rows.get(node.y) ?? []), node.x])
  }
  for (const xs of rows.values()) {
    xs.sort((a, b) => a - b)
    for (let i = 1; i < xs.length; i += 1) {
      expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(NODE_WIDTH + MIN_COLUMN_GAP - 0.001)
    }
  }
}

async function layoutOf(graph: TreeGraph) {
  const layout = await computeLayout(graph, elk)
  expectNoOverlap(layout)
  return layout
}

describe('computeLayout: generational rows', () => {
  it('single senior -> junior puts the senior on the row above', async () => {
    const layout = await layoutOf({ nodes: [n('a', 110), n('b', 111)], edges: [e('a', 'b')] })
    expect(layout.nodes.get('a')!.y).toBe(0)
    expect(layout.nodes.get('b')!.y).toBe(ROW_HEIGHT)
  })

  it('multiple seniors connect to one junior with one node each', async () => {
    const graph = {
      nodes: [n('s1', 110), n('s2', 110), n('j', 111)],
      edges: [e('s1', 'j'), e('s2', 'j')],
    }
    const layout = await layoutOf(graph)
    expect(layout.nodes.size).toBe(3)
    expect(layout.nodes.get('s1')!.y).toBe(layout.nodes.get('s2')!.y)
    expect(layout.nodes.get('j')!.y).toBeGreaterThan(layout.nodes.get('s1')!.y)
  })

  it('one senior with multiple juniors keeps juniors on the same row', async () => {
    const layout = await layoutOf({
      nodes: [n('s', 110), n('j1', 111), n('j2', 111), n('j3', 111)],
      edges: [e('s', 'j1'), e('s', 'j2'), e('s', 'j3')],
    })
    const ys = ['j1', 'j2', 'j3'].map((id) => layout.nodes.get(id)!.y)
    expect(new Set(ys).size).toBe(1)
  })

  it('aligns everyone of the same 級 even without relationships', async () => {
    const layout = await layoutOf({
      nodes: [n('a', 110), n('b', 112), n('c', 112), n('isolated', 112), n('d', 111)],
      edges: [e('a', 'b'), e('a', 'd')],
    })
    expect(layout.nodes.get('isolated')!.y).toBe(layout.nodes.get('b')!.y)
    expect(layout.nodes.get('c')!.y).toBe(layout.nodes.get('b')!.y)
    expect(layout.nodes.get('d')!.y).toBe(ROW_HEIGHT)
  })

  it('places isolated members and an empty-relationship family', async () => {
    const layout = await layoutOf({ nodes: [n('x', 105), n('y', 108)], edges: [] })
    expect(layout.nodes.size).toBe(2)
    expect(layout.rows.map((r) => r.year)).toEqual([105, 108])
  })

  it('compresses missing 級 into consecutive rows and keeps order', async () => {
    const layout = await layoutOf({
      nodes: [n('a', 100), n('b', 105), n('c', 113)],
      edges: [e('a', 'b'), e('a', 'c')],
    })
    expect(layout.rows.map((r) => r.rank)).toEqual([0, 1, 2])
    expect(layout.nodes.get('c')!.y).toBe(2 * ROW_HEIGHT)
  })

  it('handles multi-generation chains and year-skipping edges', async () => {
    const layout = await layoutOf({
      nodes: [n('g1', 100), n('g2', 101), n('g3', 102), n('g4', 103)],
      edges: [e('g1', 'g2'), e('g2', 'g3'), e('g3', 'g4'), e('g1', 'g3')],
    })
    const ys = ['g1', 'g2', 'g3', 'g4'].map((id) => layout.nodes.get(id)!.y)
    expect(ys).toEqual([0, ROW_HEIGHT, 2 * ROW_HEIGHT, 3 * ROW_HEIGHT])
  })

  it('returns an empty layout for an empty family', async () => {
    const layout = await computeLayout({ nodes: [], edges: [] }, elk)
    expect(layout.nodes.size).toBe(0)
  })

  it('lays out a 1,000-member family with many disconnected groups quickly', async () => {
    // Shaped like real data: unknown seniors split the family into many groups,
    // some juniors have two seniors, some edges skip a year.
    const nodes: TreeNodeInput[] = []
    const edges: TreeEdgeInput[] = []
    let seed = 42
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    const pick = () => Math.floor(rand() * 71)
    for (let year = 0; year < 14; year += 1) {
      for (let i = 0; i < 71; i += 1) {
        const id = `m${year}-${i}`
        nodes.push(n(id, 100 + year))
        const roll = rand()
        if (year === 0 || roll < 0.12) continue
        const seniorYear = year > 1 && rand() > 0.85 ? year - 2 : year - 1
        const first = pick()
        edges.push(e(`m${seniorYear}-${first}`, id))
        const second = pick()
        if (roll > 0.8 && second !== first) edges.push(e(`m${seniorYear}-${second}`, id))
      }
    }
    const started = performance.now()
    const layout = await layoutOf({ nodes, edges })
    const elapsed = performance.now() - started
    expect(layout.nodes.size).toBe(994)
    expect(elapsed).toBeLessThan(5_000)
  }, 30_000)
})

describe('graph helpers', () => {
  const graph: TreeGraph = {
    nodes: [n('a', 100), n('b', 100), n('c', 101), n('d', 102), n('e', 102), n('z', 101)],
    edges: [e('a', 'c'), e('b', 'c'), e('c', 'd'), e('c', 'e')],
  }

  it('finds all ancestors through multiple seniors', () => {
    expect(ancestorsOf('d', graph.edges)).toEqual(new Set(['c', 'a', 'b']))
  })

  it('finds all descendants through multiple juniors', () => {
    expect(descendantsOf('a', graph.edges)).toEqual(new Set(['c', 'd', 'e']))
  })

  it('marks lineage edges separately for highlighting', () => {
    const { ancestorEdges, descendantEdges } = lineageEdges('c', graph.edges)
    expect(ancestorEdges).toEqual(new Set(['a->c', 'b->c']))
    expect(descendantEdges).toEqual(new Set(['c->d', 'c->e']))
  })

  it('builds a focus subgraph limited by depth', () => {
    const focused = focusSubgraph(graph, 'd', 1)
    expect(focused.nodes.map((x) => x.id).sort()).toEqual(['c', 'd'])
    expect(focused.edges.map((x) => x.id)).toEqual(['c->d'])
  })

  it('returns the full graph when the focus member is not present', () => {
    expect(focusSubgraph(graph, 'missing', 1)).toBe(graph)
  })

  it('filters by 級 range and drops dangling edges', () => {
    const filtered = filterByYears(graph, 101, 102)
    expect(filtered.nodes.map((x) => x.id).sort()).toEqual(['c', 'd', 'e', 'z'])
    expect(filtered.edges.map((x) => x.id).sort()).toEqual(['c->d', 'c->e'])
  })

  it('ranks distinct 級 ascending', () => {
    expect([...yearRanks(graph.nodes)]).toEqual([
      [100, 0],
      [101, 1],
      [102, 2],
    ])
  })
})
