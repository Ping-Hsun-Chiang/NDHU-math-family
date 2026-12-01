import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { EmptyState, ErrorState, ListSkeleton } from '@/components/common/QueryState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { MyAccount, MyMember } from '@/features/auth/api'
import { memberRequestsKey, relationshipRequestsKey } from '@/features/portal/keys'
import { ProfileRequestForm } from '@/features/portal/ProfileRequestForm'
import { RelationshipRequestForm } from '@/features/portal/RelationshipRequestForm'
import {
  fetchMyMemberRequests,
  fetchMyRelationshipRequests,
  MEMBER_REQUEST_TYPE_LABEL,
  RELATIONSHIP_REQUEST_TYPE_LABEL,
} from '@/features/portal/request-api'
import { useFamilies } from '@/features/public/queries'
import { formatDateTime, formatYear } from '@/lib/format'

const FIELD_LABEL: Record<string, string> = {
  name: '姓名',
  student_year: '級別',
  family_id: '家族',
  photo_url: '照片',
  introduction: '個人介紹',
  show_photo: '公開照片',
  show_introduction: '公開介紹',
}

function describeValue(key: string, value: unknown, familyName: (id: string) => string): string {
  if (value === null || value === undefined || value === '') return '（空白）'
  if (key === 'family_id' && typeof value === 'string') return familyName(value)
  if (key === 'student_year' && typeof value === 'number') return formatYear(value)
  if (key === 'photo_url') return '新照片'
  if (typeof value === 'boolean') return value ? '公開' : '不公開'
  return typeof value === 'string' ? value : JSON.stringify(value)
}

export function RequestHistory({ account }: { account: MyAccount & { member: MyMember } }) {
  const memberRequests = useQuery({ queryKey: memberRequestsKey, queryFn: fetchMyMemberRequests })
  const relationshipRequests = useQuery({
    queryKey: relationshipRequestsKey,
    queryFn: fetchMyRelationshipRequests,
  })
  const families = useFamilies()
  const familyName = (id: string) => families.data?.find((f) => f.id === id)?.name ?? '其他家族'
  const [revisingId, setRevisingId] = useState<string | null>(null)

  if (memberRequests.isError) return <ErrorState error={memberRequests.error} />
  if (relationshipRequests.isError) return <ErrorState error={relationshipRequests.error} />
  if (memberRequests.isPending || relationshipRequests.isPending) return <ListSkeleton rows={3} />

  const total = memberRequests.data.length + relationshipRequests.data.length
  if (total === 0) {
    return <EmptyState title="還沒有任何申請紀錄" />
  }

  return (
    <div className="grid gap-6">
      {memberRequests.data.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">個人資料申請</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {memberRequests.data.map((r) => (
                <li key={r.id} className="rounded-lg border p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    <span className="font-medium">{MEMBER_REQUEST_TYPE_LABEL[r.requestType]}</span>
                    <span className="ml-auto text-muted-foreground">
                      {formatDateTime(r.createdAt)}
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-1">
                    {Object.entries(r.proposedData).map(([key, value]) => (
                      <div key={key} className="flex flex-wrap gap-x-2">
                        <dt className="text-muted-foreground">{FIELD_LABEL[key] ?? key}：</dt>
                        <dd>
                          <span className="text-muted-foreground line-through">
                            {describeValue(key, r.currentData[key], familyName)}
                          </span>
                          {' → '}
                          <span className="font-medium">
                            {describeValue(key, value, familyName)}
                          </span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-muted-foreground">原因：{r.reason}</p>
                  {r.reviewerNote ? (
                    <p className="mt-1">
                      審核備註：<span className="font-medium">{r.reviewerNote}</span>
                    </p>
                  ) : null}
                  {r.status === 'needs_revision' ? (
                    revisingId === r.id ? (
                      <div className="mt-4 border-t pt-4">
                        <ProfileRequestForm
                          account={account}
                          revising={r}
                          onDone={() => {
                            setRevisingId(null)
                          }}
                        />
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setRevisingId(r.id)
                        }}
                      >
                        補件並重新送出
                      </Button>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {relationshipRequests.data.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">直屬關係申請</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {relationshipRequests.data.map((r) => (
                <li key={r.id} className="rounded-lg border p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    <span className="font-medium">
                      {RELATIONSHIP_REQUEST_TYPE_LABEL[r.requestType]}
                    </span>
                    <span className="ml-auto text-muted-foreground">
                      {formatDateTime(r.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2">
                    直屬學長姐 <span className="font-medium">{r.senior?.name ?? '（已移除）'}</span>
                    {' → '}
                    直屬學弟妹 <span className="font-medium">{r.junior?.name ?? '（已移除）'}</span>
                  </p>
                  <p className="mt-2 text-muted-foreground">原因：{r.reason}</p>
                  {r.reviewerNote ? (
                    <p className="mt-1">
                      審核備註：<span className="font-medium">{r.reviewerNote}</span>
                    </p>
                  ) : null}
                  {r.status === 'needs_revision' ? (
                    revisingId === r.id ? (
                      <div className="mt-4 border-t pt-4">
                        <RelationshipRequestForm
                          member={account.member}
                          revising={r}
                          onDone={() => {
                            setRevisingId(null)
                          }}
                        />
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setRevisingId(r.id)
                        }}
                      >
                        補件並重新送出
                      </Button>
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
