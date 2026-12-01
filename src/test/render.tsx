import type { Session } from '@supabase/supabase-js'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { AuthContext } from '@/features/auth/auth-context'
import { routes } from '@/router'

interface RenderOptions {
  /** Signed-in session for the test; `null` means a visitor. */
  session?: Session | null
}

/** Render the real route tree at `path` with an isolated query cache. */
export function renderRoute(path: string, options: RenderOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext value={{ session: options.session ?? null }}>
        <RouterProvider router={router} />
      </AuthContext>
    </QueryClientProvider>,
  )
  return { ...utils, router, queryClient }
}

/** Minimal session object for components that only read the user id / email. */
export function fakeSession(userId: string, email = 'member@example.test'): Session {
  return {
    access_token: 'test',
    refresh_token: 'test',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: userId,
      email,
      aud: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-12-01T00:00:00Z',
    },
  }
}
