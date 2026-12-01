import { ArrowLeft, GitBranch, MessageSquareWarning } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { PageContainer } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { PublicMember } from '@/features/public/api'
import { useMember, useMemberRelations } from '@/features/public/queries'
import { formatYear } from '@/lib/format'

function RelationList({
  title,
  people,
  emptyText,
}: {
  title: string
  people: PublicMember[]
  emptyText: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {title}
          <span className="ml-2 text-sm font-normal text-muted-foreground">{people.length} 位</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {people.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul className="grid gap-2">
            {people.map((person) => (
              <li key={person.id}>
                <Link
                  to={`/members/${person.id}`}
                  className="flex items-center gap-3 rounded-md p-2 transition-colors hover:bg-muted"
                >
                  <MemberAvatar name={person.name} className="size-8" />
                  <span className="font-medium">{person.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {formatYear(person.studentYear)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

export default function MemberProfilePage() {
  const { memberId = '' } = useParams()
  const member = useMember(memberId)
  const relations = useMemberRelations(memberId)

  if (member.isError) {
    return (
      <PageContainer>
        <ErrorState error={member.error} />
      </PageContainer>
    )
  }
  if (member.isPending) {
    return (
      <PageContainer>
        <ListSkeleton rows={3} />
      </PageContainer>
    )
  }
  if (member.data === null) {
    return (
      <PageContainer>
        <EmptyState
          title="找不到這位系友"
          description="資料可能已移除，或網址有誤。"
          action={
            <Button asChild variant="outline" size="sm">
              <Link to="/members">回到系友名錄</Link>
            </Button>
          }
        />
      </PageContainer>
    )
  }

  const person = member.data
  return (
    <PageContainer>
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-2">
        <Link to="/members">
          <ArrowLeft />
          系友名錄
        </Link>
      </Button>

      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <MemberAvatar name={person.name} className="size-24 text-3xl" />
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-primary">{person.name}</h1>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{formatYear(person.studentYear)}</Badge>
            <Badge variant="outline">{person.familyName}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button asChild>
            <Link to={`/tree/${person.familyId}?focus=${person.id}`}>
              <GitBranch />
              在族譜中查看
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`/feedback?member=${person.id}`}>
              <MessageSquareWarning />
              回報資料錯誤
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {relations.isError ? (
          <ErrorState error={relations.error} className="md:col-span-2" />
        ) : relations.isPending ? (
          <ListSkeleton rows={2} className="md:col-span-2" />
        ) : (
          <>
            <RelationList
              title="直屬學長姐"
              people={relations.data.seniors}
              emptyText="尚未登錄直屬學長姐。"
            />
            <RelationList
              title="直屬學弟妹"
              people={relations.data.juniors}
              emptyText="尚未登錄直屬學弟妹。"
            />
          </>
        )}
      </div>
    </PageContainer>
  )
}
