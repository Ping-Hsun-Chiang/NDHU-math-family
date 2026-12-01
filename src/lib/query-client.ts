import { QueryClient } from '@tanstack/react-query'

import { getErrorCode } from '@/lib/errors'

/** Permission and business-rule errors will not succeed on retry. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (getErrorCode(error)) return false
  return failureCount < 2
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        retry: shouldRetry,
      },
      mutations: {
        retry: false,
      },
    },
  })
}
