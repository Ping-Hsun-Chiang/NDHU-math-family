import type { Database } from '@/lib/database.types'
import { getSupabase } from '@/lib/supabase'

type Views = Database['public']['Views']

/** Views return nullable columns in generated types; these narrow the ones that are NOT NULL in SQL. */
export interface PublicFamily {
  id: string
  name: string
  description: string | null
  memberCount: number
  yearCount: number
  yearMin: number | null
  yearMax: number | null
}

export interface PublicMember {
  id: string
  name: string
  studentYear: number
  familyId: string
  familyName: string
  photoPath: string | null
  introduction: string | null
  createdAt: string
}

export interface PublicRelationship {
  id: string
  seniorId: string
  juniorId: string
  familyId: string
}

export interface PublicStats {
  familyCount: number
  memberCount: number
  yearCount: number
  yearMin: number | null
  yearMax: number | null
  relationshipCount: number
}

function required<T>(value: T | null, field: string): T {
  if (value === null) throw new Error(`Unexpected null in ${field}`)
  return value
}

export function toPublicFamily(row: Views['public_families']['Row']): PublicFamily {
  return {
    id: required(row.id, 'public_families.id'),
    name: required(row.name, 'public_families.name'),
    description: row.description,
    memberCount: row.member_count ?? 0,
    yearCount: row.year_count ?? 0,
    yearMin: row.year_min,
    yearMax: row.year_max,
  }
}

export function toPublicMember(row: Views['public_members']['Row']): PublicMember {
  return {
    id: required(row.id, 'public_members.id'),
    name: required(row.name, 'public_members.name'),
    studentYear: required(row.student_year, 'public_members.student_year'),
    familyId: required(row.family_id, 'public_members.family_id'),
    familyName: required(row.family_name, 'public_members.family_name'),
    photoPath: row.photo_url,
    introduction: row.introduction,
    createdAt: required(row.created_at, 'public_members.created_at'),
  }
}

export function toPublicRelationship(
  row: Views['public_relationships']['Row'],
): PublicRelationship {
  return {
    id: required(row.id, 'public_relationships.id'),
    seniorId: required(row.senior_id, 'public_relationships.senior_id'),
    juniorId: required(row.junior_id, 'public_relationships.junior_id'),
    familyId: required(row.family_id, 'public_relationships.family_id'),
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Route params are untrusted; only well-formed UUIDs are sent to the API. */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

const MEMBER_COLUMNS =
  'id, name, student_year, family_id, family_name, photo_url, introduction, created_at'

export async function fetchStats(): Promise<PublicStats> {
  const { data, error } = await getSupabase().from('public_stats').select('*').single()
  if (error) throw error
  return {
    familyCount: data.family_count ?? 0,
    memberCount: data.member_count ?? 0,
    yearCount: data.year_count ?? 0,
    yearMin: data.year_min,
    yearMax: data.year_max,
    relationshipCount: data.relationship_count ?? 0,
  }
}

export async function fetchFamilies(): Promise<PublicFamily[]> {
  const { data, error } = await getSupabase()
    .from('public_families')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return data.map(toPublicFamily)
}

export async function fetchLatestMembers(limit: number): Promise<PublicMember[]> {
  const { data, error } = await getSupabase()
    .from('public_members')
    .select(MEMBER_COLUMNS)
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .limit(limit)
  if (error) throw error
  return data.map(toPublicMember)
}

export type MemberSort = 'year_desc' | 'year_asc' | 'name_asc'

export interface MemberQuery {
  search?: string
  year?: number | null
  familyId?: string | null
  sort?: MemberSort
  page?: number
  pageSize?: number
}

export interface MemberPage {
  members: PublicMember[]
  total: number
  page: number
  pageSize: number
}

/** Escape PostgREST `ilike` wildcards so user input is matched literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

export async function fetchMembers(query: MemberQuery): Promise<MemberPage> {
  const page = Math.max(1, query.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 24))
  const from = (page - 1) * pageSize

  let request = getSupabase().from('public_members').select(MEMBER_COLUMNS, { count: 'exact' })

  const search = query.search?.trim()
  if (search) request = request.ilike('name', `%${escapeLike(search)}%`)
  if (query.year != null) request = request.eq('student_year', query.year)
  if (query.familyId && isUuid(query.familyId)) request = request.eq('family_id', query.familyId)

  switch (query.sort ?? 'year_desc') {
    case 'year_asc':
      request = request.order('student_year', { ascending: true }).order('name')
      break
    case 'name_asc':
      request = request.order('name', { ascending: true }).order('student_year')
      break
    default:
      request = request.order('student_year', { ascending: false }).order('name')
  }

  const { data, error, count } = await request.order('id').range(from, from + pageSize - 1)
  if (error) throw error
  return { members: data.map(toPublicMember), total: count ?? 0, page, pageSize }
}

export async function fetchMember(id: string): Promise<PublicMember | null> {
  if (!isUuid(id)) return null
  const { data, error } = await getSupabase()
    .from('public_members')
    .select(MEMBER_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data ? toPublicMember(data) : null
}

export async function fetchMembersByIds(ids: readonly string[]): Promise<PublicMember[]> {
  if (ids.length === 0) return []
  const { data, error } = await getSupabase()
    .from('public_members')
    .select(MEMBER_COLUMNS)
    .in('id', [...ids])
  if (error) throw error
  return data.map(toPublicMember)
}

/** Raw relationship rows that involve one member (ids are needed for change requests). */
export async function fetchMemberEdges(memberId: string): Promise<PublicRelationship[]> {
  if (!isUuid(memberId)) return []
  const { data, error } = await getSupabase()
    .from('public_relationships')
    .select('*')
    .or(`senior_id.eq.${memberId},junior_id.eq.${memberId}`)
  if (error) throw error
  return data.map(toPublicRelationship)
}

export interface MemberRelations {
  seniors: PublicMember[]
  juniors: PublicMember[]
}

export async function fetchMemberRelations(memberId: string): Promise<MemberRelations> {
  if (!isUuid(memberId)) return { seniors: [], juniors: [] }
  const { data, error } = await getSupabase()
    .from('public_relationships')
    .select('*')
    .or(`senior_id.eq.${memberId},junior_id.eq.${memberId}`)
  if (error) throw error

  const edges = data.map(toPublicRelationship)
  const seniorIds = edges.filter((e) => e.juniorId === memberId).map((e) => e.seniorId)
  const juniorIds = edges.filter((e) => e.seniorId === memberId).map((e) => e.juniorId)
  const people = await fetchMembersByIds([...seniorIds, ...juniorIds])
  const byId = new Map(people.map((p) => [p.id, p]))
  const sortByYearThenName = (a: PublicMember, b: PublicMember) =>
    a.studentYear - b.studentYear || a.name.localeCompare(b.name, 'zh-Hant')

  return {
    seniors: seniorIds.flatMap((id) => byId.get(id) ?? []).sort(sortByYearThenName),
    juniors: juniorIds.flatMap((id) => byId.get(id) ?? []).sort(sortByYearThenName),
  }
}

export interface FamilyGraph {
  members: PublicMember[]
  relationships: PublicRelationship[]
}

/** PostgREST returns at most this many rows per request (supabase `api.max_rows`). */
export const API_PAGE_SIZE = 1000

/** Reads every page of a ranged query so large families are never truncated. */
export async function collectPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: Error | null }>,
  pageSize = API_PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

/** Loads one family's nodes and edges for the tree (one family at a time). */
export async function fetchFamilyGraph(familyId: string): Promise<FamilyGraph> {
  if (!isUuid(familyId)) return { members: [], relationships: [] }
  const supabase = getSupabase()
  const [members, relationships] = await Promise.all([
    collectPages((from, to) =>
      supabase
        .from('public_members')
        .select(MEMBER_COLUMNS)
        .eq('family_id', familyId)
        .order('id')
        .range(from, to),
    ),
    collectPages((from, to) =>
      supabase
        .from('public_relationships')
        .select('*')
        .eq('family_id', familyId)
        .order('id')
        .range(from, to),
    ),
  ])
  return {
    members: members.map(toPublicMember),
    relationships: relationships.map(toPublicRelationship),
  }
}

/** Signs photo paths. Storage RLS only signs photos that are publicly shown. */
export async function fetchPhotoUrls(paths: readonly string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths)]
  const result: Record<string, string> = {}
  const chunkSize = 200
  for (let i = 0; i < unique.length; i += chunkSize) {
    const { data, error } = await getSupabase()
      .storage.from('member-photos')
      .createSignedUrls(unique.slice(i, i + chunkSize), 60 * 60)
    if (error) throw error
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) result[item.path] = item.signedUrl
    }
  }
  return result
}
