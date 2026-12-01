import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { fetchAdminOverview } from '@/features/admin/admin-api'
import { adminKeys } from '@/features/admin/keys'
import { formatNumber } from '@/lib/format'

function Tile({ label, value, to }: { label: string; value: number; to: string }) {
  return (
    <Link to={to} className="block">
      <Card className="h-full transition-colors hover:bg-muted/50">
        <CardHeader>
          <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold text-primary tabular-nums">{formatNumber(value)}</p>
        </CardContent>
      </Card>
    </Link>
  )
}

export default function AdminOverviewPage() {
  const overview = useQuery({ queryKey: adminKeys.overview(), queryFn: fetchAdminOverview })

  return (
    <div className="grid gap-6">
      <PageHeader title="系統總覽" description="正式資料與待處理申請的概況。" />
      {overview.isError ? (
        <ErrorState error={overview.error} />
      ) : overview.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <>
          <section className="grid gap-3">
            <h2 className="font-semibold">待審核申請</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Tile
                label="身分認領"
                value={overview.data.pendingBindings}
                to="/admin/reviews?tab=binding"
              />
              <Tile
                label="個人資料"
                value={overview.data.pendingProfiles}
                to="/admin/reviews?tab=profile"
              />
              <Tile
                label="直屬關係"
                value={overview.data.pendingRelationships}
                to="/admin/reviews?tab=relationship"
              />
            </div>
          </section>
          <section className="grid gap-3">
            <h2 className="font-semibold">正式資料</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="系友（未刪除）" value={overview.data.members} to="/admin/members" />
              <Tile
                label="停用中的系友"
                value={overview.data.inactiveMembers}
                to="/admin/members?state=inactive"
              />
              <Tile label="家族" value={overview.data.families} to="/admin/families" />
              <Tile
                label="直屬關係"
                value={overview.data.relationships}
                to="/admin/relationships"
              />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
