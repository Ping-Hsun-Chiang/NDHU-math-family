import { ArrowRight, GitFork, Layers, Network, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { EmptyState, ErrorState } from '@/components/common/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { SITE } from '@/config/site'
import { useLatestMembers, usePhotoUrls, useStats } from '@/features/public/queries'
import { formatNumber, formatYear, formatYearRange } from '@/lib/format'

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string
  value: string | undefined
  hint?: string | undefined
  icon: ReactNode
}) {
  return (
    <Card className="gap-2">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <span className="text-primary" aria-hidden="true">
          {icon}
        </span>
      </CardHeader>
      <CardContent>
        {value === undefined ? (
          <Skeleton className="h-8 w-20" />
        ) : (
          <p className="text-3xl font-semibold tracking-tight text-primary tabular-nums">{value}</p>
        )}
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  )
}

function StatsSection() {
  const stats = useStats()
  if (stats.isError) {
    return (
      <ErrorState
        error={stats.error}
        onRetry={() => {
          void stats.refetch()
        }}
      />
    )
  }
  const data = stats.data
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        label="家族總數"
        value={data && formatNumber(data.familyCount)}
        icon={<Network className="size-5" />}
      />
      <StatCard
        label="登錄人數"
        value={data && formatNumber(data.memberCount)}
        icon={<Users className="size-5" />}
      />
      <StatCard
        label="涵蓋級數"
        value={data && formatNumber(data.yearCount)}
        hint={data && formatYearRange(data.yearMin, data.yearMax)}
        icon={<Layers className="size-5" />}
      />
      <StatCard
        label="直屬關係"
        value={data && formatNumber(data.relationshipCount)}
        icon={<GitFork className="size-5" />}
      />
    </div>
  )
}

function LatestMembers() {
  const latest = useLatestMembers(8)
  const photos = usePhotoUrls(latest.data?.map((m) => m.photoPath) ?? [])

  if (latest.isError) {
    return <ErrorState error={latest.error} />
  }
  if (latest.isPending) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    )
  }
  if (latest.data.length === 0) {
    return <EmptyState title="目前還沒有登錄的系友" />
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {latest.data.map((member) => (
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
  )
}

export default function HomePage() {
  return (
    <>
      <section className="border-b bg-gradient-to-b from-secondary/70 to-background">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 md:py-20">
          <div className="max-w-3xl space-y-5">
            <p className="text-sm font-medium tracking-wide text-primary/80">{SITE.department}</p>
            <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-5xl">
              {SITE.name}
            </h1>
            <p className="text-lg text-muted-foreground">
              應用數學系每一屆新生都會經過分家與抽直屬，在家族中與歷屆學長姐、學弟妹建立起傳承。
              這個平台把歷屆的家族與直屬關係數位化，讓這份連結能長久保存並持續更新。
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/tree">
                  進入族譜
                  <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/families">瀏覽家族</Link>
              </Button>
              <Button asChild size="lg" variant="ghost">
                <Link to="/members">搜尋系友</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl space-y-12 px-4 py-12 sm:px-6">
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">平台概況</h2>
          <StatsSection />
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">最新加入系友</h2>
            <Button asChild variant="link" className="px-0">
              <Link to="/members">查看全部</Link>
            </Button>
          </div>
          <LatestMembers />
        </div>
      </section>
    </>
  )
}
