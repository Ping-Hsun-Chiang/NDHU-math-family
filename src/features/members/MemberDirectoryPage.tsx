import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { PageContainer, PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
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
import type { MemberSort } from '@/features/public/api'
import { useFamilies, useMembers, usePhotoUrls, useStats } from '@/features/public/queries'
import { formatNumber, formatYear } from '@/lib/format'

const PAGE_SIZE = 24
const ALL = 'all'
const SORT_OPTIONS: { value: MemberSort; label: string }[] = [
  { value: 'year_desc', label: '級別（新到舊）' },
  { value: 'year_asc', label: '級別（舊到新）' },
  { value: 'name_asc', label: '姓名' },
]

function parseSort(value: string | null): MemberSort {
  return SORT_OPTIONS.some((o) => o.value === value) ? (value as MemberSort) : 'year_desc'
}

function parsePositiveInt(value: string | null): number | null {
  if (!value) return null
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

export default function MemberDirectoryPage() {
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const year = parsePositiveInt(params.get('year'))
  const familyId = params.get('family')
  const sort = parseSort(params.get('sort'))
  const page = parsePositiveInt(params.get('page')) ?? 1

  const [searchInput, setSearchInput] = useState(search)

  function update(next: Record<string, string | null>, resetPage = true) {
    setParams(
      (current) => {
        const merged = new URLSearchParams(current)
        for (const [key, value] of Object.entries(next)) {
          if (value === null || value === '') merged.delete(key)
          else merged.set(key, value)
        }
        if (resetPage) merged.delete('page')
        return merged
      },
      { replace: true },
    )
  }

  // Debounce typing into the URL so each keystroke does not hit the API.
  useEffect(() => {
    if (searchInput === search) return
    const timer = window.setTimeout(() => {
      update({ q: searchInput.trim() || null })
    }, 300)
    return () => {
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `update` is stable in behaviour
  }, [searchInput, search])

  const families = useFamilies()
  const stats = useStats()
  const members = useMembers({ search, year, familyId, sort, page, pageSize: PAGE_SIZE })
  const photos = usePhotoUrls(members.data?.members.map((m) => m.photoPath) ?? [])

  const years: number[] = []
  if (stats.data?.yearMin != null && stats.data.yearMax != null) {
    for (let y = stats.data.yearMax; y >= stats.data.yearMin; y -= 1) years.push(y)
  }
  const total = members.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <PageContainer>
      <PageHeader title="系友名錄" description="依姓名、級別與家族搜尋系友。" />

      <form
        role="search"
        className="mt-8 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault()
          update({ q: searchInput.trim() || null })
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="member-search">姓名</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="member-search"
              type="search"
              placeholder="輸入姓名"
              className="pl-8"
              value={searchInput}
              maxLength={50}
              onChange={(event) => {
                setSearchInput(event.target.value)
              }}
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="member-year">級別</Label>
          <Select
            value={year ? String(year) : ALL}
            onValueChange={(value) => {
              update({ year: value === ALL ? null : value })
            }}
          >
            <SelectTrigger id="member-year" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>全部級別</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {formatYear(y)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="member-family">家族</Label>
          <Select
            value={familyId ?? ALL}
            onValueChange={(value) => {
              update({ family: value === ALL ? null : value })
            }}
          >
            <SelectTrigger id="member-family" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>全部家族</SelectItem>
              {families.data?.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="member-sort">排序</Label>
          <Select
            value={sort}
            onValueChange={(value) => {
              update({ sort: value === 'year_desc' ? null : value })
            }}
          >
            <SelectTrigger id="member-sort" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </form>

      <div className="mt-6" aria-live="polite">
        {members.isError ? (
          <ErrorState
            error={members.error}
            onRetry={() => {
              void members.refetch()
            }}
          />
        ) : members.isPending ? (
          <ListSkeleton rows={8} className="sm:grid-cols-2 lg:grid-cols-3" />
        ) : members.data.members.length === 0 ? (
          <EmptyState title="找不到符合條件的系友" description="試試其他姓名、級別或家族。" />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              共 {formatNumber(total)} 位系友，第 {page} / {pageCount} 頁
            </p>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {members.data.members.map((member) => (
                <li key={member.id}>
                  <Link
                    to={`/members/${member.id}`}
                    className="flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-muted"
                  >
                    <MemberAvatar
                      name={member.name}
                      src={member.photoPath ? photos.data?.[member.photoPath] : undefined}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{member.name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {formatYear(member.studentYear)}・{member.familyName}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <nav aria-label="分頁" className="mt-6 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  update({ page: page - 1 > 1 ? String(page - 1) : null }, false)
                }}
              >
                <ChevronLeft />
                上一頁
              </Button>
              <span className="px-2 text-sm text-muted-foreground tabular-nums">
                {page} / {pageCount}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pageCount}
                onClick={() => {
                  update({ page: String(page + 1) }, false)
                }}
              >
                下一頁
                <ChevronRight />
              </Button>
            </nav>
          </>
        )}
      </div>
    </PageContainer>
  )
}
