import type { Database, Json } from '@/lib/database.types'
import { fetchMembersByIds, type PublicMember } from '@/features/public/api'
import type { RequestStatus } from '@/lib/status'
import { getSupabase } from '@/lib/supabase'

type Functions = Database['public']['Functions']

// ---------------------------------------------------------------------------
// Profile change requests
// ---------------------------------------------------------------------------

/** Fields a member may ask to change; keys match the database whitelist. */
export interface ProfileProposal {
  name?: string
  student_year?: number
  family_id?: string
  photo_url?: string | null
  introduction?: string | null
  show_photo?: boolean
  show_introduction?: boolean
}

export type MemberRequestType =
  'name' | 'student_year' | 'family' | 'photo' | 'introduction' | 'visibility' | 'multiple'

export const MEMBER_REQUEST_TYPE_LABEL: Record<MemberRequestType, string> = {
  name: '修改姓名',
  student_year: '修改級別',
  family: '修改家族',
  photo: '修改照片',
  introduction: '修改介紹',
  visibility: '修改公開設定',
  multiple: '修改多項資料',
}

export interface MemberChangeRequest {
  id: string
  memberId: string
  requestType: MemberRequestType
  currentData: Record<string, unknown>
  proposedData: Record<string, unknown>
  reason: string
  status: RequestStatus
  reviewerNote: string | null
  reviewedAt: string | null
  createdAt: string
}

function asRecord(value: Json): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {}
}

export async function fetchMyMemberRequests(): Promise<MemberChangeRequest[]> {
  const { data, error } = await getSupabase()
    .from('member_change_requests')
    .select(
      'id, member_id, request_type, current_data, proposed_data, reason, status, reviewer_note, reviewed_at, created_at',
    )
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map((row) => ({
    id: row.id,
    memberId: row.member_id,
    requestType: row.request_type as MemberRequestType,
    currentData: asRecord(row.current_data),
    proposedData: asRecord(row.proposed_data),
    reason: row.reason,
    status: row.status,
    reviewerNote: row.reviewer_note,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  }))
}

export async function submitMemberChangeRequest(
  proposal: ProfileProposal,
  reason: string,
): Promise<string> {
  const { data, error } = await getSupabase().rpc('submit_member_change_request', {
    p_proposed: proposal as Json,
    p_reason: reason,
  })
  if (error) throw error
  return data
}

export async function reviseMemberChangeRequest(
  requestId: string,
  proposal: ProfileProposal,
  reason: string,
): Promise<void> {
  const { error } = await getSupabase().rpc('revise_member_change_request', {
    p_request_id: requestId,
    p_proposed: proposal as Json,
    p_reason: reason,
  })
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Photos (private bucket; uploads go into the uploader's own folder)
// ---------------------------------------------------------------------------

export const PHOTO_MAX_BYTES = 2 * 1024 * 1024
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export function validatePhoto(file: File): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return '照片僅接受 JPEG、PNG 或 WebP'
  if (file.size > PHOTO_MAX_BYTES) return '照片大小不可超過 2 MB'
  return null
}

export async function uploadPhoto(userId: string, file: File): Promise<string> {
  const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${userId}/${crypto.randomUUID()}.${extension}`
  const { error } = await getSupabase()
    .storage.from('member-photos')
    .upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  return path
}

/** Signed URL for a photo the caller may read (own uploads, public photos, or admin). */
export async function signPhoto(path: string): Promise<string | null> {
  const { data, error } = await getSupabase()
    .storage.from('member-photos')
    .createSignedUrl(path, 60 * 10)
  if (error) return null
  return data.signedUrl
}

// ---------------------------------------------------------------------------
// Relationship change requests
// ---------------------------------------------------------------------------

export type RelationshipRequestType = 'add' | 'update' | 'delete'

export const RELATIONSHIP_REQUEST_TYPE_LABEL: Record<RelationshipRequestType, string> = {
  add: '新增直屬關係',
  update: '修改直屬關係',
  delete: '刪除直屬關係',
}

export interface RelationshipChangeRequest {
  id: string
  requestType: RelationshipRequestType
  relationshipId: string | null
  senior: PublicMember | null
  junior: PublicMember | null
  seniorId: string
  juniorId: string
  currentData: Record<string, unknown> | null
  reason: string
  status: RequestStatus
  reviewerNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export async function fetchMyRelationshipRequests(): Promise<RelationshipChangeRequest[]> {
  const { data, error } = await getSupabase()
    .from('relationship_change_requests')
    .select(
      'id, request_type, relationship_id, senior_id, junior_id, current_data, reason, status, reviewer_note, reviewed_at, created_at',
    )
    .order('created_at', { ascending: false })
  if (error) throw error
  const people = await fetchMembersByIds([
    ...new Set(data.flatMap((r) => [r.senior_id, r.junior_id])),
  ])
  const byId = new Map(people.map((p) => [p.id, p]))
  return data.map((row) => ({
    id: row.id,
    requestType: row.request_type as RelationshipRequestType,
    relationshipId: row.relationship_id,
    seniorId: row.senior_id,
    juniorId: row.junior_id,
    senior: byId.get(row.senior_id) ?? null,
    junior: byId.get(row.junior_id) ?? null,
    currentData: row.current_data === null ? null : asRecord(row.current_data),
    reason: row.reason,
    status: row.status,
    reviewerNote: row.reviewer_note,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  }))
}

export async function submitRelationshipChangeRequest(input: {
  type: RelationshipRequestType
  relationshipId: string | null
  seniorId: string | null
  juniorId: string | null
  reason: string
}): Promise<string> {
  // Generated types mark every argument non-null, but the function accepts NULL
  // for the relationship (add) and for the pair (delete).
  const args = {
    p_request_type: input.type,
    p_relationship_id: input.relationshipId,
    p_senior_id: input.seniorId,
    p_junior_id: input.juniorId,
    p_reason: input.reason,
  } as unknown as Functions['submit_relationship_change_request']['Args']
  const { data, error } = await getSupabase().rpc('submit_relationship_change_request', args)
  if (error) throw error
  return data
}

export async function reviseRelationshipChangeRequest(input: {
  requestId: string
  seniorId: string | null
  juniorId: string | null
  reason: string
}): Promise<void> {
  const args = {
    p_request_id: input.requestId,
    p_senior_id: input.seniorId,
    p_junior_id: input.juniorId,
    p_reason: input.reason,
  } as unknown as Functions['revise_relationship_change_request']['Args']
  const { error } = await getSupabase().rpc('revise_relationship_change_request', args)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Client-side pre-checks (the database re-validates everything)
// ---------------------------------------------------------------------------

export function relationshipProblem(senior: PublicMember, junior: PublicMember): string | null {
  if (senior.id === junior.id) return '不能將自己設為自己的直屬'
  if (senior.familyId !== junior.familyId) return '不允許跨家族建立直屬關係'
  if (senior.studentYear >= junior.studentYear) {
    return '直屬學長姐的級別必須早於學弟妹，同級不能互為直屬'
  }
  return null
}
