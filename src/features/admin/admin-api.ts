/**
 * Super-admin data access. These calls go straight to the tables / admin RPCs;
 * RLS and the RPCs' own `assert_super_admin()` reject anyone else.
 */
import type { Database, Json } from '@/lib/database.types'
import { collectPages, escapeLike, isUuid } from '@/features/public/api'
import { getSupabase } from '@/lib/supabase'

type Tables = Database['public']['Tables']
export type MemberRow = Tables['members']['Row']
export type FamilyRow = Tables['families']['Row']
export type FeedbackRow = Tables['feedback']['Row']
// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export interface AdminOverview {
  newFeedback: number
  members: number
  families: number
  relationships: number
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const supabase = getSupabase()
  const head = { count: 'exact', head: true } as const
  const results = await Promise.all([
    supabase.from('feedback').select('id', head).eq('status', 'new'),
    supabase.from('members').select('id', head),
    supabase.from('families').select('id', head),
    supabase.from('relationships').select('id', head),
  ])
  for (const result of results) {
    if (result.error) throw result.error
  }
  const [feedback, members, families, relationships] = results.map((r) => r.count ?? 0)
  return {
    newFeedback: feedback ?? 0,
    members: members ?? 0,
    families: families ?? 0,
    relationships: relationships ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Families
// ---------------------------------------------------------------------------

export async function fetchAllFamilies(): Promise<FamilyRow[]> {
  const { data, error } = await getSupabase().from('families').select('*').order('position')
  if (error) throw error
  return data
}

/** The 13 families are fixed; only the name and description can change. */
export async function updateFamily(input: {
  id: string
  name: string
  description: string | null
}): Promise<void> {
  const { error } = await getSupabase()
    .from('families')
    .update({ name: input.name, description: input.description })
    .eq('id', input.id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export interface AdminMemberQuery {
  search?: string
  familyId?: string | null
  page?: number
  pageSize?: number
}

export async function fetchAdminMembers(
  query: AdminMemberQuery,
): Promise<{ rows: MemberRow[]; total: number }> {
  const page = Math.max(1, query.page ?? 1)
  const pageSize = query.pageSize ?? 50
  let request = getSupabase().from('members').select('*', { count: 'exact' })
  const search = query.search?.trim()
  if (search) request = request.ilike('name', `%${escapeLike(search)}%`)
  if (query.familyId && isUuid(query.familyId)) request = request.eq('family_id', query.familyId)
  const from = (page - 1) * pageSize
  const {
    data,
    error,
    count: total,
  } = await request
    .order('student_year', { ascending: false })
    .order('name')
    .range(from, from + pageSize - 1)
  if (error) throw error
  return { rows: data, total: total ?? 0 }
}

export async function fetchMemberById(id: string): Promise<MemberRow | null> {
  const { data, error } = await getSupabase().from('members').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

export async function fetchMembersByIdsAdmin(ids: readonly string[]): Promise<MemberRow[]> {
  if (ids.length === 0) return []
  const { data, error } = await getSupabase()
    .from('members')
    .select('*')
    .in('id', [...ids])
  if (error) throw error
  return data
}

export interface MemberInput {
  name: string
  student_year: number
  family_id: string
}

export async function saveMember(id: string | undefined, input: MemberInput): Promise<string> {
  const supabase = getSupabase()
  if (id) {
    const { error } = await supabase.from('members').update(input).eq('id', id)
    if (error) throw error
    return id
  }
  const { data, error } = await supabase.from('members').insert(input).select('id').single()
  if (error) throw error
  return data.id
}

/** Deleting a member also deletes their relationships (ON DELETE CASCADE). */
export async function deleteMember(id: string): Promise<void> {
  const { error } = await getSupabase().from('members').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Relationships
// ---------------------------------------------------------------------------

export interface AdminRelationship {
  id: string
  seniorId: string
  juniorId: string
  senior: Pick<MemberRow, 'id' | 'name' | 'student_year'> | null
  junior: Pick<MemberRow, 'id' | 'name' | 'student_year'> | null
}

export async function fetchFamilyRelationships(familyId: string): Promise<AdminRelationship[]> {
  if (!isUuid(familyId)) return []
  const supabase = getSupabase()
  // Inner joins filter by the senior's family on the server (no huge id lists in the URL).
  const rows = await collectPages((from, to) =>
    supabase
      .from('relationships')
      .select(
        'id, senior_id, junior_id, senior:members!relationships_senior_id_fkey!inner(id, name, student_year, family_id), junior:members!relationships_junior_id_fkey(id, name, student_year)',
      )
      .eq('senior.family_id', familyId)
      .order('id')
      .range(from, to),
  )
  return rows
    .map((r) => ({
      id: r.id,
      seniorId: r.senior_id,
      juniorId: r.junior_id,
      senior: { id: r.senior.id, name: r.senior.name, student_year: r.senior.student_year },
      junior: r.junior,
    }))
    .sort(
      (a, b) =>
        a.senior.student_year - b.senior.student_year ||
        a.senior.name.localeCompare(b.senior.name, 'zh-Hant'),
    )
}

export async function saveRelationship(input: {
  id?: string | undefined
  seniorId: string
  juniorId: string
}): Promise<void> {
  const supabase = getSupabase()
  const values = { senior_id: input.seniorId, junior_id: input.juniorId }
  const { error } = input.id
    ? await supabase.from('relationships').update(values).eq('id', input.id)
    : await supabase.from('relationships').insert(values)
  if (error) throw error
}

export async function deleteRelationship(id: string): Promise<void> {
  const { error } = await getSupabase().from('relationships').delete().eq('id', id)
  if (error) throw error
}

/** One member's direct seniors and juniors, with the relationship ids (for removing). */
export interface MemberLink {
  relationshipId: string
  member: Pick<MemberRow, 'id' | 'name' | 'student_year' | 'family_id'>
}

export async function fetchMemberLinks(
  memberId: string,
): Promise<{ seniors: MemberLink[]; juniors: MemberLink[] }> {
  if (!isUuid(memberId)) return { seniors: [], juniors: [] }
  const supabase = getSupabase()
  const cols = 'id, name, student_year, family_id'
  const [up, down] = await Promise.all([
    supabase
      .from('relationships')
      .select(`id, member:members!relationships_senior_id_fkey(${cols})`)
      .eq('junior_id', memberId),
    supabase
      .from('relationships')
      .select(`id, member:members!relationships_junior_id_fkey(${cols})`)
      .eq('senior_id', memberId),
  ])
  if (up.error) throw up.error
  if (down.error) throw down.error
  const toLinks = (rows: { id: string; member: MemberLink['member'] }[]) =>
    rows
      .map((r) => ({ relationshipId: r.id, member: r.member }))
      .sort(
        (a, b) =>
          a.member.student_year - b.member.student_year ||
          a.member.name.localeCompare(b.member.name, 'zh-Hant'),
      )
  return { seniors: toLinks(up.data), juniors: toLinks(down.data) }
}

export interface MovePlan {
  family: { id: string; name: string; position: number }
  /** The member and everyone below them. */
  moved: { id: string; name: string; student_year: number }[]
  /** Links to seniors outside the moved group; they are removed by the move. */
  removed: {
    senior_id: string
    senior_name: string
    senior_year: number
    junior_id: string
    junior_name: string
    junior_year: number
  }[]
}

/**
 * Moves a member and everyone below them to another family. With `dryRun`
 * nothing is written and the result shows who would move and which links go.
 */
export async function moveMemberFamily(
  memberId: string,
  familyId: string,
  dryRun: boolean,
): Promise<MovePlan> {
  const { data, error } = await getSupabase().rpc('admin_move_member_family', {
    p_member_id: memberId,
    p_family_id: familyId,
    p_dry_run: dryRun,
  })
  if (error) throw error
  return data as unknown as MovePlan
}

// ---------------------------------------------------------------------------
// Feedback inbox
// ---------------------------------------------------------------------------

export type FeedbackStatus = 'new' | 'done'

export async function fetchFeedback(status: FeedbackStatus): Promise<FeedbackRow[]> {
  const { data, error } = await getSupabase()
    .from('feedback')
    .select('*')
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return data
}

export async function setFeedbackStatus(
  id: string,
  status: FeedbackStatus,
  adminId: string,
): Promise<void> {
  const { error } = await getSupabase()
    .from('feedback')
    .update(
      status === 'done'
        ? { status, handled_at: new Date().toISOString(), handled_by: adminId }
        : { status, handled_at: null, handled_by: null },
    )
    .eq('id', id)
  if (error) throw error
}

export async function deleteFeedback(id: string): Promise<void> {
  const { error } = await getSupabase().from('feedback').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

export type AdminLogRow = Tables['admin_logs']['Row']

export async function fetchAdminLogs(query: {
  targetType?: string | null
  page?: number
  pageSize?: number
}): Promise<{ rows: AdminLogRow[]; total: number }> {
  const page = Math.max(1, query.page ?? 1)
  const pageSize = query.pageSize ?? 50
  let request = getSupabase().from('admin_logs').select('*', { count: 'exact' })
  if (query.targetType) request = request.eq('target_type', query.targetType)
  const from = (page - 1) * pageSize
  const {
    data,
    error,
    count: total,
  } = await request.order('created_at', { ascending: false }).range(from, from + pageSize - 1)
  if (error) throw error
  return { rows: data, total: total ?? 0 }
}

// ---------------------------------------------------------------------------
// Import / export
// ---------------------------------------------------------------------------

export interface BackupFile {
  format: 'ndhu-math-family-backup'
  version: number
  exported_at: string
  tables: {
    families: FamilyRow[]
    members: MemberRow[]
    relationships: Tables['relationships']['Row'][]
    admins: Tables['admins']['Row'][]
    feedback: FeedbackRow[]
    admin_logs: AdminLogRow[]
  }
}

/** One consistent snapshot of every table (not limited by API page size). */
export async function exportBackup(): Promise<BackupFile> {
  const { data, error } = await getSupabase().rpc('admin_export_backup')
  if (error) throw error
  return data as unknown as BackupFile
}

export interface ImportResult {
  members_created: number
  members_updated: number
  relationships_created: number
  relationships_skipped: number
}

export async function importBatch(payload: unknown): Promise<ImportResult> {
  const { data, error } = await getSupabase().rpc('admin_import_batch', {
    p_payload: payload as Json,
  })
  if (error) throw error
  return data as unknown as ImportResult
}
