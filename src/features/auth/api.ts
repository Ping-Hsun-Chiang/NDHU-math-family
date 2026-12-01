import { z } from 'zod'

import { getSupabase } from '@/lib/supabase'

const memberSchema = z.object({
  id: z.string(),
  name: z.string(),
  student_year: z.number(),
  family_id: z.string(),
  family_name: z.string(),
  photo_url: z.string().nullable(),
  introduction: z.string().nullable(),
  show_photo: z.boolean(),
  show_introduction: z.boolean(),
  version: z.number(),
})

const accountSchema = z.object({
  user_id: z.string(),
  email: z.string().nullable(),
  email_confirmed: z.boolean(),
  role: z.enum(['super_admin', 'verified_member']).nullable(),
  is_super_admin: z.boolean(),
  is_verified_member: z.boolean(),
  member: memberSchema.nullable(),
})

export type MyAccount = z.infer<typeof accountSchema>
export type MyMember = z.infer<typeof memberSchema>

/** Where Supabase sends the user back after clicking the email link. */
export function authRedirectUrl(): string {
  return new URL(`${import.meta.env.BASE_URL}auth/callback`, window.location.origin).toString()
}

export async function sendLoginCode(email: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: true },
  })
  if (error) throw error
}

export async function verifyLoginCode(email: string, token: string): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut()
  if (error) throw error
}

/** Account status straight from the database (roles are never read from the JWT). */
export async function fetchMyAccount(): Promise<MyAccount | null> {
  const { data, error } = await getSupabase().rpc('get_my_account')
  if (error) throw error
  if (data === null) return null
  return accountSchema.parse(data)
}
