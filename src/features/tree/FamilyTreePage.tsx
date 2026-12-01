import '@xyflow/react/dist/style.css'

import { useQuery } from '@tanstack/react-query'
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import { Crosshair, Search, UserRound, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { EmptyState, ErrorState } from '@/components/common/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import type { PublicMember } from '@/features/public/api'
import { useFamilies, useFamilyGraph, usePhotoUrls } from '@/features/public/queries'
import { buildFlowElements } from '@/features/tree/flow'
import { computeLayout, NODE_HEIGHT, NODE_WIDTH } from '@/features/tree/layout/computeLayout'
import { getElkEngine } from '@/features/tree/layout/elk-engine'
import {
  ancestorsOf,
  descendantsOf,
  filterByYears,
  focusSubgraph,
  type TreeGraph,
} from '@/features/tree/layout/graph'
import { nodeTypes } from '@/features/tree/node-types'
import { YearAxis } from '@/features/tree/YearAxis'
import { formatYear } from '@/lib/format'

const ALL = 'all'
const DEFAULT_DEPTH = 2
/** Above this size the tree opens on the most recent 級 instead of everything. */
const LARGE_FAMILY = 300
const RECENT_YEARS = 6

type TreeMember = PublicMember & { studentYear: number }

function parseYear(value: string | null): number | null {
  if (!value) return null
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

function TreeCanvas({ familyId }: { familyId: string }) {
  const [params, setParams] = useSearchParams()
  const focusId = params.get('focus')
  const nearOnly = params.get('near') === '1'
  const depth = Math.min(5, Math.max(1, parseYear(params.get('depth')) ?? DEFAULT_DEPTH))
  const fromParam = params.get('from')
  const explicitFrom = parseYear(fromParam)
  const toYear = parseYear(params.get('to'))

  const graphQuery = useFamilyGraph(familyId)
  const [selectedId, setSelectedId] = useState<string | null>(focusId)
  const [search, setSearch] = useState('')
  const flow = useReactFlow()

  // When the URL focus changes, select that member (adjusting state during render).
  const [previousFocusId, setPreviousFocusId] = useState(focusId)
  if (previousFocusId !== focusId) {
    setPreviousFocusId(focusId)
    setSelectedId(focusId)
  }

  function setParam(next: Record<string, string | null>) {
    setParams(
      (current) => {
        const merged = new URLSearchParams(current)
        for (const [key, value] of Object.entries(next)) {
          if (value === null) merged.delete(key)
          else merged.set(key, value)
        }
        return merged
      },
      { replace: true },
    )
  }

  const allMembers: TreeMember[] = useMemo(() => graphQuery.data?.members ?? [], [graphQuery.data])
  const membersById = useMemo(() => new Map(allMembers.map((m) => [m.id, m])), [allMembers])
  const years = useMemo(
    () => [...new Set(allMembers.map((m) => m.studentYear))].sort((a, b) => a - b),
    [allMembers],
  )

  // Large families open on the most recent 級 unless the URL already chose a
  // range ("from=all" shows everything) or a member to focus on.
  const autoRange =
    fromParam === null && toYear === null && !focusId && allMembers.length > LARGE_FAMILY
  const fromYear = autoRange ? (years.at(-RECENT_YEARS) ?? null) : explicitFrom

  // Apply 級 range, then optionally keep only generations near the focused member.
  const visible: TreeGraph<TreeMember> = useMemo(() => {
    const full: TreeGraph<TreeMember> = {
      nodes: allMembers,
      edges: graphQuery.data?.relationships ?? [],
    }
    const ranged = filterByYears(full, fromYear, toYear)
    return nearOnly && focusId ? focusSubgraph(ranged, focusId, depth) : ranged
  }, [allMembers, graphQuery.data, fromYear, toYear, nearOnly, focusId, depth])

  const layoutQuery = useQuery({
    queryKey: [
      'tree-layout',
      familyId,
      graphQuery.dataUpdatedAt,
      fromYear,
      toYear,
      nearOnly ? focusId : null,
      nearOnly ? depth : null,
    ],
    queryFn: () => computeLayout(visible, getElkEngine()),
    enabled: graphQuery.isSuccess,
    staleTime: Infinity,
  })

  const photos = usePhotoUrls(visible.nodes.map((m) => m.photoPath))

  const matches = useMemo(() => {
    const q = search.trim()
    if (!q) return []
    // Search the whole family, not just the rows currently shown.
    return allMembers.filter((m) => m.name.includes(q)).slice(0, 8)
  }, [search, allMembers])

  const elements = useMemo(() => {
    if (!layoutQuery.data) return { nodes: [], edges: [] }
    return buildFlowElements({
      nodes: visible.nodes,
      edges: visible.edges,
      layout: layoutQuery.data,
      selectedId,
      matchIds: new Set(matches.map((m) => m.id)),
      photoUrls: photos.data,
    })
  }, [layoutQuery.data, visible, selectedId, matches, photos.data])

  function centerOn(id: string) {
    const position = layoutQuery.data?.nodes.get(id)
    if (!position) return
    void flow.setCenter(position.x + NODE_WIDTH / 2, position.y + NODE_HEIGHT / 2, {
      zoom: 1,
      duration: 500,
    })
  }

  // Locate the focused member once the layout is ready.
  useEffect(() => {
    if (focusId && layoutQuery.data?.nodes.has(focusId)) {
      const position = layoutQuery.data.nodes.get(focusId)
      if (position) {
        void flow.setCenter(position.x + NODE_WIDTH / 2, position.y + NODE_HEIGHT / 2, {
          zoom: 1,
          duration: 500,
        })
      }
    }
  }, [focusId, layoutQuery.data, flow])

  const selected = selectedId ? membersById.get(selectedId) : undefined
  const lineageCounts = useMemo(() => {
    if (!selectedId) return null
    return {
      ancestors: ancestorsOf(selectedId, visible.edges).size,
      descendants: descendantsOf(selectedId, visible.edges).size,
    }
  }, [selectedId, visible.edges])

  if (graphQuery.isError) {
    return <ErrorState error={graphQuery.error} className="m-4" />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-end gap-3 border-b bg-background px-4 py-3">
        <div className="relative grid w-full gap-1.5 sm:w-64">
          <Label htmlFor="tree-search">搜尋定位</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="tree-search"
              placeholder="輸入姓名"
              className="pl-8"
              value={search}
              maxLength={50}
              autoComplete="off"
              onChange={(e) => {
                setSearch(e.target.value)
              }}
            />
          </div>
          {matches.length > 0 ? (
            <ul
              role="listbox"
              aria-label="搜尋結果"
              className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-md"
            >
              {matches.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={m.id === selectedId}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => {
                      setSearch('')
                      if (layoutQuery.data?.nodes.has(m.id)) {
                        setSelectedId(m.id)
                        centerOn(m.id)
                      } else {
                        // Outside the current range: focus on them and nearby generations.
                        setParam({ focus: m.id, near: '1', from: null, to: null })
                      }
                    }}
                  >
                    <span>{m.name}</span>
                    <span className="text-muted-foreground">{formatYear(m.studentYear)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="tree-from">級別範圍</Label>
          <div className="flex items-center gap-1.5">
            <Select
              value={fromYear ? String(fromYear) : ALL}
              onValueChange={(v) => {
                setParam({ from: v })
              }}
            >
              <SelectTrigger id="tree-from" className="w-28" aria-label="起始級別">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>最早</SelectItem>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {formatYear(y)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground">–</span>
            <Select
              value={toYear ? String(toYear) : ALL}
              onValueChange={(v) => {
                setParam({ to: v === ALL ? null : v })
              }}
            >
              <SelectTrigger className="w-28" aria-label="結束級別">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>最新</SelectItem>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {formatYear(y)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {focusId ? (
          <div className="grid gap-1.5">
            <Label htmlFor="tree-depth">只看附近世代</Label>
            <div className="flex items-center gap-1.5">
              <Button
                variant={nearOnly ? 'default' : 'outline'}
                size="sm"
                aria-pressed={nearOnly}
                onClick={() => {
                  setParam({ near: nearOnly ? null : '1' })
                }}
              >
                {nearOnly ? '已開啟' : '開啟'}
              </Button>
              <Select
                value={String(depth)}
                onValueChange={(v) => {
                  setParam({ depth: v })
                }}
              >
                <SelectTrigger id="tree-depth" className="w-24" aria-label="上下代數">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5].map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      上下 {d} 代
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-4 bg-tree-edge-ancestor" /> 學長姐
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-4 bg-tree-edge-descendant" /> 學弟妹
          </span>
          <span>共 {visible.nodes.length} 人</span>
        </div>
      </div>

      {autoRange ? (
        <div className="flex flex-wrap items-center gap-2 border-b bg-secondary/60 px-4 py-2 text-sm">
          <span>
            這個家族共 {allMembers.length} 人，為了清楚閱讀，預設只顯示最近 {RECENT_YEARS}{' '}
            個級別。可用搜尋定位或調整級別範圍。
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setParam({ from: ALL })
            }}
          >
            顯示全部
          </Button>
        </div>
      ) : null}

      {/* Canvas */}
      <div className="relative min-h-[60svh] flex-1">
        {graphQuery.isPending || layoutQuery.isPending ? (
          <div className="absolute inset-0 grid place-items-center" aria-busy="true">
            <div className="grid w-64 gap-3">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <p className="text-center text-sm text-muted-foreground">正在排列族譜…</p>
            </div>
          </div>
        ) : layoutQuery.isError ? (
          <ErrorState error={layoutQuery.error} className="m-4" />
        ) : visible.nodes.length === 0 ? (
          <EmptyState title="這個範圍沒有系友" className="m-4" />
        ) : (
          <ReactFlow
            nodes={elements.nodes}
            edges={elements.edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1, minZoom: 0.35 }}
            minZoom={0.05}
            maxZoom={2}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesFocusable={false}
            onlyRenderVisibleElements
            onNodeClick={(_, node) => {
              setSelectedId(node.id)
            }}
            onPaneClick={() => {
              setSelectedId(null)
            }}
            aria-label="家族族譜圖"
          >
            <Background gap={24} color="var(--border)" />
            <YearAxis rows={layoutQuery.data.rows} />
            <Controls showInteractive={false} position="bottom-left" />
            <MiniMap pannable zoomable className="!hidden md:!block" nodeColor="var(--primary)" />
          </ReactFlow>
        )}

        {selected ? (
          <aside
            aria-label="選取的系友"
            className="absolute top-3 right-3 z-10 w-[min(20rem,calc(100%-1.5rem))] rounded-xl border bg-card p-4 shadow-lg"
          >
            <div className="flex items-start gap-3">
              <MemberAvatar
                name={selected.name}
                src={selected.photoPath ? photos.data?.[selected.photoPath] : undefined}
                className="size-12"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{selected.name}</p>
                <Badge variant="secondary" className="mt-1">
                  {formatYear(selected.studentYear)}
                </Badge>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="關閉"
                onClick={() => {
                  setSelectedId(null)
                }}
              >
                <X />
              </Button>
            </div>
            {lineageCounts ? (
              <p className="mt-3 text-sm text-muted-foreground">
                上代 {lineageCounts.ancestors} 人・下代 {lineageCounts.descendants} 人（已高亮）
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link to={`/members/${selected.id}`}>
                  <UserRound />
                  個人頁
                </Link>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setParam({ focus: selected.id, near: '1' })
                }}
              >
                <Crosshair />
                只看附近世代
              </Button>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  )
}

export default function FamilyTreePage() {
  const { familyId } = useParams()
  const families = useFamilies()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  // /tree without a family opens the first family.
  useEffect(() => {
    const first = families.data?.[0]
    if (!familyId && first) {
      void navigate(`/tree/${first.id}`, { replace: true })
    }
  }, [familyId, families.data, navigate])

  return (
    <div className="flex h-[calc(100svh-4rem)] flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <h1 className="text-xl font-semibold text-primary">家族族譜</h1>
        <Select
          value={familyId ?? ''}
          onValueChange={(id) => {
            const keep = new URLSearchParams(params)
            keep.delete('focus')
            keep.delete('near')
            const query = keep.toString()
            void navigate(`/tree/${id}${query ? `?${query}` : ''}`)
          }}
        >
          <SelectTrigger className="w-48" aria-label="選擇家族">
            <SelectValue placeholder="選擇家族" />
          </SelectTrigger>
          <SelectContent>
            {families.data?.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="hidden text-sm text-muted-foreground md:block">
          學長姐在上、學弟妹在下；點選人物可高亮其直屬上下代。
        </p>
      </div>

      {families.isError ? (
        <ErrorState error={families.error} className="m-4" />
      ) : familyId ? (
        <ReactFlowProvider key={familyId}>
          <TreeCanvas familyId={familyId} />
        </ReactFlowProvider>
      ) : families.data?.length === 0 ? (
        <EmptyState title="目前還沒有家族資料" className="m-4" />
      ) : (
        <div className="grid flex-1 place-items-center">
          <Skeleton className="h-10 w-64" />
        </div>
      )}
    </div>
  )
}
