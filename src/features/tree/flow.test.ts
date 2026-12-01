import ELK from 'elkjs/lib/elk.bundled.js'
import { describe, expect, it } from 'vitest'

import { buildFlowElements } from '@/features/tree/flow'
import { computeLayout } from '@/features/tree/layout/computeLayout'
import type { MemberFlowNode } from '@/features/tree/nodes'

const elk = new ELK()
const node = (id: string, studentYear: number) => ({ id, name: id, studentYear, photoPath: null })

const nodes = [node('a', 100), node('b', 100), node('c', 101), node('d', 102), node('x', 101)]
const edges = [
  { id: 'r1', seniorId: 'a', juniorId: 'c' },
  { id: 'r2', seniorId: 'b', juniorId: 'c' },
  { id: 'r3', seniorId: 'c', juniorId: 'd' },
]

async function build(selectedId: string | null, matchIds: string[] = []) {
  const layout = await computeLayout({ nodes, edges }, elk)
  return buildFlowElements({
    nodes,
    edges,
    layout,
    selectedId,
    matchIds: new Set(matchIds),
    photoUrls: {},
  })
}

const memberNodes = (els: Awaited<ReturnType<typeof build>>) =>
  els.nodes.filter((n): n is MemberFlowNode => n.type === 'member')

describe('buildFlowElements', () => {
  it('creates exactly one node per member and one edge per relationship', async () => {
    const els = await build(null)
    expect(
      memberNodes(els)
        .map((n) => n.id)
        .sort(),
    ).toEqual(['a', 'b', 'c', 'd', 'x'])
    expect(els.edges.map((e) => e.id).sort()).toEqual(['r1', 'r2', 'r3'])
  })

  it('keeps two seniors as two separate edges into the same junior', async () => {
    const els = await build(null)
    const intoC = els.edges.filter((e) => e.target === 'c')
    expect(intoC).toHaveLength(2)
    expect(new Set(intoC.map((e) => e.source))).toEqual(new Set(['a', 'b']))
  })

  it('adds one year label per generation row', async () => {
    const els = await build(null)
    expect(els.nodes.filter((n) => n.type === 'year').map((n) => n.id)).toEqual([
      'year-100',
      'year-101',
      'year-102',
    ])
  })

  it('highlights seniors and juniors of the selected member and dims the rest', async () => {
    const els = await build('c')
    const byId = new Map(memberNodes(els).map((n) => [n.id, n.data.highlight]))
    expect(byId.get('c')).toBe('selected')
    expect(byId.get('a')).toBe('ancestor')
    expect(byId.get('b')).toBe('ancestor')
    expect(byId.get('d')).toBe('descendant')
    expect(byId.get('x')).toBe('dimmed')
  })

  it('marks search matches without a selection', async () => {
    const els = await build(null, ['x'])
    const x = memberNodes(els).find((n) => n.id === 'x')
    expect(x?.data.highlight).toBe('match')
  })
})
