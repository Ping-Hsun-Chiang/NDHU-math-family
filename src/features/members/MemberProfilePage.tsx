import { ArrowLeft, GitBranch } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { MemberAvatar } from '@/components/common/MemberAvatar'
import { PageContainer } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { PublicMember } from '@/features/public/api'
import { useMember, useMemberRelations, usePhotoUrls } from '@/features/public/queries'
import { formatYear } from '@/lib/format'

function RelationList({
  title,
  people,
  emptyText,
  photos,
}: {
  title: string
  people: PublicMember[]
  emptyText: string
  photos: Record<string, string> | undefined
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
                  <MemberAvatar
                    name={person.name}
                    src={person.photoPath ? photos?.[person.photoPath] : undefined}
                    className="size-8"
                  />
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
  const photos = usePhotoUrls([
    member.data?.photoPath ?? null,
    ...(relations.data?.seniors.map((p) => p.photoPath) ?? []),
    ...(relations.data?.juniors.map((p) => p.photoPath) ?? []),
  ])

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
        <MemberAvatar
          name={person.name}
          src={person.photoPath ? photos.data?.[person.photoPath] : undefined}
          className="size-24 text-3xl"
        />
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-primary">{person.name}</h1>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{formatYear(person.studentYear)}</Badge>
            <Badge variant="outline">{person.familyName}</Badge>
          </div>
        </div>
        <Button asChild className="sm:ml-auto">
          <Link to={`/tree/${person.familyId}?focus=${person.id}`}>
            <GitBranch />
            在族譜中查看
          </Link>
        </Button>
      </div>

      {person.introduction ? (
        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="text-base">個人介紹</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="leading-relaxed whitespace-pre-line">{person.introduction}</p>
          </CardContent>
        </Card>
      ) : null}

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
              photos={photos.data}
            />
            <RelationList
              title="直屬學弟妹"
              people={relations.data.juniors}
              emptyText="尚未登錄直屬學弟妹。"
              photos={photos.data}
            />
          </>
        )}
      </div>
    </PageContainer>
  )
}
