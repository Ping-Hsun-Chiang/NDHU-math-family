import { useQuery } from '@tanstack/react-query'
import { Check, Search, UserPlus } from 'lucide-react'
import { useDeferredValue, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fetchMembers, type PublicMember } from '@/features/public/api'
import { formatYear } from '@/lib/format'
import { cn } from '@/lib/utils'

interface MemberPickerProps {
  id: string
  value: PublicMember | null
  onChange: (member: PublicMember | null) => void
  /** Restrict results to one family (e.g. relationships must stay within a family). */
  familyId?: string | undefined
  /** Members that cannot be chosen (e.g. yourself). */
  excludeIds?: readonly string[]
  placeholder?: string
  /** When given, offers to create a new member with the typed name. */
  onCreate?: (name: string) => void
}

/** Search-as-you-type picker over the public member directory. */
export function MemberPicker({
  id,
  value,
  onChange,
  familyId,
  excludeIds = [],
  placeholder = '輸入姓名搜尋',
  onCreate,
}: MemberPickerProps) {
  const [term, setTerm] = useState('')
  const deferred = useDeferredValue(term.trim())
  const results = useQuery({
    queryKey: ['member-picker', deferred, familyId],
    queryFn: () => fetchMembers({ search: deferred, familyId, pageSize: 8, sort: 'year_desc' }),
    enabled: deferred.length > 0,
  })
  const options = (results.data?.members ?? []).filter((m) => !excludeIds.includes(m.id))

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          className="pl-8"
          placeholder={placeholder}
          value={term}
          maxLength={50}
          autoComplete="off"
          onChange={(e) => {
            setTerm(e.target.value)
          }}
        />
      </div>
      {value ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            已選擇：
            <span className="font-medium">
              {value.name}（{formatYear(value.studentYear)}・{value.familyName}）
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(null)
            }}
          >
            清除
          </Button>
        </div>
      ) : null}
      {deferred && options.length > 0 ? (
        <ul
          role="listbox"
          aria-label="搜尋結果"
          className="max-h-60 overflow-auto rounded-md border"
        >
          {options.map((m) => {
            const selected = value?.id === m.id
            return (
              <li key={m.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted',
                    selected && 'bg-secondary',
                  )}
                  onClick={() => {
                    onChange(m)
                    setTerm('')
                  }}
                >
                  <span>
                    {m.name}
                    <span className="ml-2 text-muted-foreground">
                      {formatYear(m.studentYear)}・{m.familyName}
                    </span>
                  </span>
                  {selected ? <Check className="size-4 text-primary" /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : deferred && results.isSuccess ? (
        <p className="text-sm text-muted-foreground">找不到符合的系友。</p>
      ) : null}
      {onCreate && deferred && results.isSuccess ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onCreate(deferred)
              setTerm('')
            }}
          >
            <UserPlus />
            新增「{deferred}」為新系友
          </Button>
        </div>
      ) : null}
    </div>
  )
}
