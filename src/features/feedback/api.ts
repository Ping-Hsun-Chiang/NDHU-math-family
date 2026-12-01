import { getSupabase } from '@/lib/supabase'

export interface FeedbackInput {
  senderName: string
  contact: string
  memberId: string | null
  message: string
}

/**
 * Sends a visitor message. Visitors may insert but never read feedback, so the
 * row is not returned (`return=minimal`).
 */
export async function submitFeedback(input: FeedbackInput): Promise<void> {
  const { error } = await getSupabase()
    .from('feedback')
    .insert({
      sender_name: input.senderName.trim() || null,
      contact: input.contact.trim() || null,
      member_id: input.memberId,
      message: input.message.trim(),
    })
  if (error) throw error
}
