import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { env } from '@/lib/env'

let client: SupabaseClient | null = null

/**
 * Lazily create the browser Supabase client.
 * Uses only the public anon key; every permission is enforced by RLS in the database.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client
  if (!env.ok) {
    throw new Error(`Supabase 環境變數設定錯誤：${env.errors.join('；')}`)
  }
  client = createClient(env.env.VITE_SUPABASE_URL, env.env.VITE_SUPABASE_ANON_KEY, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  return client
}
