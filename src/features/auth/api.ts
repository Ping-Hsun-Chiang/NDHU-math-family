import { getSupabase } from '@/lib/supabase'

export interface MyMember {
  id: string
  name: string
  student_year: number
  family_id: string
  family_name: string
  photo_url: string | null
  introduction: string | null
  show_photo: boolean
  show_introduction: boolean
  version: number
}

export interface MyAccount {
  user_id: string
  email: string | null
  email_confirmed: boolean
  role: 'super_admin' | 'verified_member' | null
  is_super_admin: boolean
  is_verified_member: boolean
  member: MyMember | null
}

type Shape = Record<string, 'string' | 'number' | 'boolean' | 'string|null'>

function matches(value: unknown, shape: Shape): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return Object.entries(shape).every(([key, type]) =>
    type === 'string|null'
      ? record[key] === null || typeof record[key] === 'string'
      : typeof record[key] === type,
  )
}

const MEMBER_SHAPE: Shape = {
  id: 'string',
  name: 'string',
  student_year: 'number',
  family_id: 'string',
  family_name: 'string',
  photo_url: 'string|null',
  introduction: 'string|null',
  show_photo: 'boolean',
  show_introduction: 'boolean',
  version: 'number',
}

const ACCOUNT_SHAPE: Shape = {
  user_id: 'string',
  email: 'string|null',
  email_confirmed: 'boolean',
  is_super_admin: 'boolean',
  is_verified_member: 'boolean',
}

/** Validates the get_my_account payload without pulling a schema library into the first load. */
export function parseAccount(value: unknown): MyAccount {
  if (!matches(value, ACCOUNT_SHAPE)) throw new Error('Unexpected account payload')
  const role = value.role
  if (role !== null && role !== 'super_admin' && role !== 'verified_member') {
    throw new Error('Unexpected account role')
  }
  if (value.member !== null && !matches(value.member, MEMBER_SHAPE)) {
    throw new Error('Unexpected member payload')
  }
  return value as unknown as MyAccount
}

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
  return parseAccount(data)
}
