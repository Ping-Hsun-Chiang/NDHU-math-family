import { getSupabase } from '@/lib/supabase'

/** Where Supabase sends the admin back after clicking the email link. */
export function authRedirectUrl(): string {
  return new URL(`${import.meta.env.BASE_URL}auth/callback`, window.location.origin).toString()
}

/**
 * Sends a one-time sign-in code. `shouldCreateUser: false` means only accounts
 * created in the Supabase dashboard (the admin) can sign in; nobody can
 * register through the website.
 */
export async function sendLoginCode(email: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: false },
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

/** Whether the signed-in account is an admin, read from the database. */
export async function fetchIsAdmin(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('is_admin')
  if (error) throw error
  return data
}
