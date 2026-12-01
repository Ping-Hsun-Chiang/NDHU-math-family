import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export interface AuthState {
  /** `undefined` while the stored session is being restored. */
  session: Session | null | undefined
}

export const AuthContext = createContext<AuthState>({ session: undefined })

export function useSession(): AuthState['session'] {
  return useContext(AuthContext).session
}
