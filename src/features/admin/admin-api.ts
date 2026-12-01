/**
 * Super-admin data access. These calls go straight to the tables / admin RPCs;
 * RLS and the RPCs' own `assert_super_admin()` reject anyone else.
 */
import type { Database, Json } from '@/lib/database.types'
import { collectPages, escapeLike, isUuid } from '@/features/public/api'
import type { RequestStatus } from '@/lib/status'
import { getSupabase } from '@/lib/supabase'

type Tables = Database['public']['Tables']
export type MemberRow = Tables['members']['Row']
export type FamilyRow = Tables['families']['Row']
export type PrivateInfoRow = Tables['member_private_info']['Row']
/** admin_list_accounts row; left-joined columns can be NULL (generated types say otherwise). */
export interface AccountRow {
  user_id: string
  email: string | null
  email_confirmed_at: string | null
  created_at: string
  last_sign_in_at: string | null
  role: Database['public']['Enums']['app_role'] | null
  member_id: string | null
  member_name: string | null
}
export type ReviewDecision = 'approve' | 'reject' | 'needs_revision'

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export interface AdminOverview {
  pendingBindings: number
  pendingProfiles: number
  pendingRelationships: number
  members: number
  inactiveMembers: number
  families: number
  relationships: number
}

async function countPending(
  table: 'account_binding_requests' | 'member_change_requests' | 'relationship_change_requests',
): Promise<number> {
  const { count, error } = await getSupabase()
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
  if (error) throw error
  return count ?? 0
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const supabase = getSupabase()
  const head = { count: 'exact', head: true } as const
  const [
    pendingBindings,
    pendingProfiles,
    pendingRelationships,
    membersResult,
    inactiveResult,
    familiesResult,
    relationshipsResult,
  ] = await Promise.all([
    countPending('account_binding_requests'),
    countPending('member_change_requests'),
    countPending('relationship_change_requests'),
    supabase.from('members').select('id', head).is('deleted_at', null),
    supabase.from('members').select('id', head).is('deleted_at', null).eq('is_active', false),
    supabase.from('families').select('id', head),
    supabase.from('relationships').select('id', head),
  ])
  for (const result of [membersResult, inactiveResult, familiesResult, relationshipsResult]) {
    if (result.error) throw result.error
  }
  return {
    pendingBindings,
    pendingProfiles,
    pendingRelationships,
    members: membersResult.count ?? 0,
    inactiveMembers: inactiveResult.count ?? 0,
    families: familiesResult.count ?? 0,
    relationships: relationshipsResult.count ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Families
// ---------------------------------------------------------------------------

export async function fetchAllFamilies(): Promise<FamilyRow[]> {
  const { data, error } = await getSupabase().from('families').select('*').order('name')
  if (error) throw error
  return data
}

export async function saveFamily(input: {
  id?: string | undefined
  name: string
  description: string | null
  is_active: boolean
}): Promise<void> {
  const supabase = getSupabase()
  const values = { name: input.name, description: input.description, is_active: input.is_active }
  const { error } = input.id
    ? await supabase.from('families').update(values).eq('id', input.id)
    : await supabase.from('families').insert(values)
  if (error) throw error
}

export async function deleteFamily(id: string): Promise<void> {
  const { error } = await getSupabase().from('families').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export interface AdminMemberQuery {
  search?: string
  familyId?: string | null
  year?: number | null
  state?: 'active' | 'inactive' | 'deleted' | 'all'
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
  if (query.year != null) request = request.eq('student_year', query.year)
  switch (query.state ?? 'active') {
    case 'active':
      request = request.is('deleted_at', null).eq('is_active', true)
      break
    case 'inactive':
      request = request.is('deleted_at', null).eq('is_active', false)
      break
    case 'deleted':
      request = request.not('deleted_at', 'is', null)
      break
    default:
      break
  }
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
  introduction: string | null
  show_photo: boolean
  show_introduction: boolean
  is_active: boolean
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

export async function setMemberDeleted(id: string, deleted: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from('members')
    .update({ deleted_at: deleted ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}

export async function fetchPrivateInfo(memberId: string): Promise<PrivateInfoRow | null> {
  const { data, error } = await getSupabase()
    .from('member_private_info')
    .select('*')
    .eq('member_id', memberId)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function savePrivateInfo(
  memberId: string,
  info: { student_number: string | null; contact_email: string | null; admin_note: string | null },
): Promise<void> {
  const { error } = await getSupabase()
    .from('member_private_info')
    .upsert({ member_id: memberId, ...info }, { onConflict: 'member_id' })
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
  updatedAt: string
}

export async function fetchFamilyRelationships(familyId: string): Promise<AdminRelationship[]> {
  if (!isUuid(familyId)) return []
  const supabase = getSupabase()
  // Inner joins filter by the senior's family on the server (no huge id lists in the URL).
  const rows = await collectPages((from, to) =>
    supabase
      .from('relationships')
      .select(
        'id, senior_id, junior_id, updated_at, senior:members!relationships_senior_id_fkey!inner(id, name, student_year, family_id), junior:members!relationships_junior_id_fkey(id, name, student_year)',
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
      updatedAt: r.updated_at,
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

// ---------------------------------------------------------------------------
// Accounts & bindings
// ---------------------------------------------------------------------------

export async function fetchAccounts(): Promise<AccountRow[]> {
  const { data, error } = await getSupabase().rpc('admin_list_accounts')
  if (error) throw error
  return data
}

export async function bindAccount(memberId: string, userId: string): Promise<void> {
  const { error } = await getSupabase().rpc('admin_bind_account', {
    p_member_id: memberId,
    p_user_id: userId,
  })
  if (error) throw error
}

export async function unbindAccount(memberId: string): Promise<void> {
  const { error } = await getSupabase().rpc('admin_unbind_account', { p_member_id: memberId })
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Review center
// ---------------------------------------------------------------------------

export type ReviewKind = 'binding' | 'profile' | 'relationship'

export interface BindingReviewItem {
  kind: 'binding'
  id: string
  requesterId: string
  memberId: string
  message: string
  status: RequestStatus
  reviewerNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface ProfileReviewItem {
  kind: 'profile'
  id: string
  requesterId: string
  memberId: string
  requestType: string
  currentData: Record<string, unknown>
  proposedData: Record<string, unknown>
  reason: string
  status: RequestStatus
  reviewerNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface RelationshipReviewItem {
  kind: 'relationship'
  id: string
  requesterId: string
  requestType: 'add' | 'update' | 'delete'
  relationshipId: string | null
  seniorId: string
  juniorId: string
  currentData: Record<string, unknown> | null
  reason: string
  status: RequestStatus
  reviewerNote: string | null
  reviewedAt: string | null
  createdAt: string
}

function asRecord(value: Json): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {}
}

export async function fetchBindingReviews(status: RequestStatus): Promise<BindingReviewItem[]> {
  const { data, error } = await getSupabase()
    .from('account_binding_requests')
    .select('*')
    .eq('status', status)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data.map((r) => ({
    kind: 'binding',
    id: r.id,
    requesterId: r.requester_id,
    memberId: r.member_id,
    message: r.message,
    status: r.status,
    reviewerNote: r.reviewer_note,
    reviewedAt: r.reviewed_at,
    createdAt: r.created_at,
  }))
}

export async function fetchProfileReviews(status: RequestStatus): Promise<ProfileReviewItem[]> {
  const { data, error } = await getSupabase()
    .from('member_change_requests')
    .select('*')
    .eq('status', status)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data.map((r) => ({
    kind: 'profile',
    id: r.id,
    requesterId: r.requester_id,
    memberId: r.member_id,
    requestType: r.request_type,
    currentData: asRecord(r.current_data),
    proposedData: asRecord(r.proposed_data),
    reason: r.reason,
    status: r.status,
    reviewerNote: r.reviewer_note,
    reviewedAt: r.reviewed_at,
    createdAt: r.created_at,
  }))
}

export async function fetchRelationshipReviews(
  status: RequestStatus,
): Promise<RelationshipReviewItem[]> {
  const { data, error } = await getSupabase()
    .from('relationship_change_requests')
    .select('*')
    .eq('status', status)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data.map((r) => ({
    kind: 'relationship',
    id: r.id,
    requesterId: r.requester_id,
    requestType: r.request_type as 'add' | 'update' | 'delete',
    relationshipId: r.relationship_id,
    seniorId: r.senior_id,
    juniorId: r.junior_id,
    currentData: r.current_data === null ? null : asRecord(r.current_data),
    reason: r.reason,
    status: r.status,
    reviewerNote: r.reviewer_note,
    reviewedAt: r.reviewed_at,
    createdAt: r.created_at,
  }))
}

export async function reviewRequest(
  kind: ReviewKind,
  requestId: string,
  decision: ReviewDecision,
  note: string,
): Promise<void> {
  const fn =
    kind === 'binding'
      ? 'admin_review_binding_request'
      : kind === 'profile'
        ? 'admin_review_member_change_request'
        : 'admin_review_relationship_change_request'
  const { error } = await getSupabase().rpc(fn, {
    p_request_id: requestId,
    p_decision: decision,
    p_note: note,
  })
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
    member_private_info: PrivateInfoRow[]
    relationships: Tables['relationships']['Row'][]
    user_roles: Tables['user_roles']['Row'][]
    member_account_bindings: Tables['member_account_bindings']['Row'][]
    account_binding_requests: Tables['account_binding_requests']['Row'][]
    member_change_requests: Tables['member_change_requests']['Row'][]
    relationship_change_requests: Tables['relationship_change_requests']['Row'][]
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
  families_created: number
  families_updated: number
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
