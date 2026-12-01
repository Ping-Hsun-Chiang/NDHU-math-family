import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { signOut } from '@/features/auth/api'

export function useSignOut() {
  const navigate = useNavigate()
  return async () => {
    try {
      await signOut()
      toast.success('已登出')
      void navigate('/')
    } catch {
      toast.error('登出失敗，請稍後再試')
    }
  }
}
