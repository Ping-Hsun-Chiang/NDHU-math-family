import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

import { AuthContext } from '@/features/auth/auth-context'
import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'

export function AuthProvider({ children }: { children: ReactNode }) {
  // Without configuration there is no session to restore; public pages still work.
  const [session, setSession] = useState<Session | null | undefined>(env.ok ? undefined : null)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!env.ok) return
    const supabase = getSupabase()
    let active = true

    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSession(data.session)
    })

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Anything user-specific must be re-read for the new identity.
        void queryClient.invalidateQueries({ queryKey: ['me'] })
        if (event === 'SIGNED_OUT') queryClient.removeQueries({ queryKey: ['me'] })
      }
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [queryClient])

  return <AuthContext value={{ session }}>{children}</AuthContext>
}
