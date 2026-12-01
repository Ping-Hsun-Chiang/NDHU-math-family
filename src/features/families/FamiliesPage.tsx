import { GitBranch, Users } from 'lucide-react'
import { Link } from 'react-router'

import { PageContainer, PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useFamilies } from '@/features/public/queries'
import { formatNumber, formatYearRange } from '@/lib/format'

export default function FamiliesPage() {
  const families = useFamilies()

  return (
    <PageContainer>
      <PageHeader title="家族" description="應用數學系的各個家族與成員規模。" />
      <div className="mt-8">
        {families.isError ? (
          <ErrorState
            error={families.error}
            onRetry={() => {
              void families.refetch()
            }}
          />
        ) : families.isPending ? (
          <ListSkeleton rows={4} className="sm:grid-cols-2 lg:grid-cols-3" />
        ) : families.data.length === 0 ? (
          <EmptyState title="目前還沒有家族資料" />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {families.data.map((family) => (
              <li key={family.id}>
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle className="text-lg text-primary">{family.name}</CardTitle>
                    <CardDescription className="line-clamp-3 min-h-[1.25rem]">
                      {family.description ?? '尚無家族介紹。'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    <Badge variant="secondary">
                      <Users />
                      {formatNumber(family.memberCount)} 位成員
                    </Badge>
                    <Badge variant="outline">
                      {formatYearRange(family.yearMin, family.yearMax)}・共{' '}
                      {formatNumber(family.yearCount)} 個級別
                    </Badge>
                  </CardContent>
                  <CardFooter className="mt-auto gap-2">
                    <Button asChild size="sm">
                      <Link to={`/tree/${family.id}`}>
                        <GitBranch />
                        查看族譜
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="ghost">
                      <Link to={`/members?family=${family.id}`}>成員名錄</Link>
                    </Button>
                  </CardFooter>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PageContainer>
  )
}
