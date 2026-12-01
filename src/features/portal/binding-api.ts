import type { RequestStatus } from '@/lib/status'
import { fetchMembersByIds, type PublicMember } from '@/features/public/api'
import { getSupabase } from '@/lib/supabase'

export interface BindingRequest {
  id: string
  memberId: string
  member: PublicMember | null
  message: string
  status: RequestStatus
  reviewerNote: string | null
  reviewedAt: string | null
  createdAt: string
}

/** The signed-in user's own claim requests (RLS returns only their rows). */
export async function fetchMyBindingRequests(): Promise<BindingRequest[]> {
  const { data, error } = await getSupabase()
    .from('account_binding_requests')
    .select('id, member_id, message, status, reviewer_note, reviewed_at, created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  const members = await fetchMembersByIds([...new Set(data.map((r) => r.member_id))])
  const byId = new Map(members.map((m) => [m.id, m]))
  return data.map((row) => ({
    id: row.id,
    memberId: row.member_id,
    member: byId.get(row.member_id) ?? null,
    message: row.message,
    status: row.status,
    reviewerNote: row.reviewer_note,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  }))
}

export async function submitBindingRequest(memberId: string, message: string): Promise<string> {
  const { data, error } = await getSupabase().rpc('submit_binding_request', {
    p_member_id: memberId,
    p_message: message,
  })
  if (error) throw error
  return data
}

export async function reviseBindingRequest(
  requestId: string,
  memberId: string,
  message: string,
): Promise<void> {
  const { error } = await getSupabase().rpc('revise_binding_request', {
    p_request_id: requestId,
    p_member_id: memberId,
    p_message: message,
  })
  if (error) throw error
}
