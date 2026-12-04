import { createBrowserRouter, type RouteObject } from 'react-router'

import { AppShell } from '@/components/layout/AppShell'
import HomePage from '@/features/home/HomePage'
import NotFoundPage from '@/pages/NotFoundPage'
import RouteErrorPage from '@/pages/RouteErrorPage'

/** Code-split a page module whose default export is the route component. */
function page(load: () => Promise<{ default: React.ComponentType }>): RouteObject['lazy'] {
  return async () => ({ Component: (await load()).default })
}

export const routes: RouteObject[] = [
  {
    path: '/',
    Component: AppShell,
    ErrorBoundary: RouteErrorPage,
    children: [
      { index: true, Component: HomePage },
      { path: 'families', lazy: page(() => import('@/features/families/FamiliesPage')) },
      { path: 'tree', lazy: page(() => import('@/features/tree/FamilyTreePage')) },
      { path: 'tree/:familyId', lazy: page(() => import('@/features/tree/FamilyTreePage')) },
      { path: 'members', lazy: page(() => import('@/features/members/MemberDirectoryPage')) },
      {
        path: 'members/:memberId',
        lazy: page(() => import('@/features/members/MemberProfilePage')),
      },
      { path: 'login', lazy: page(() => import('@/features/auth/LoginPage')) },
      { path: 'auth/callback', lazy: page(() => import('@/features/auth/AuthCallbackPage')) },
      { path: 'feedback', lazy: page(() => import('@/features/feedback/FeedbackPage')) },
      {
        path: 'admin',
        lazy: page(() => import('@/features/admin/AdminLayout')),
        children: [
          { index: true, lazy: page(() => import('@/features/admin/AdminOverviewPage')) },
          { path: 'feedback', lazy: page(() => import('@/features/admin/FeedbackAdminPage')) },
          { path: 'members', lazy: page(() => import('@/features/admin/MembersAdminPage')) },
          {
            path: 'members/:memberId',
            lazy: page(() => import('@/features/admin/MemberDetailAdminPage')),
          },
          { path: 'families', lazy: page(() => import('@/features/admin/FamiliesAdminPage')) },
          {
            path: 'relationships',
            lazy: page(() => import('@/features/admin/RelationshipsAdminPage')),
          },
          { path: 'data', lazy: page(() => import('@/features/admin/DataAdminPage')) },
          { path: 'logs', lazy: page(() => import('@/features/admin/LogsAdminPage')) },
        ],
      },
      { path: '*', Component: NotFoundPage },
    ],
  },
]

/**
 * The basename comes from Vite's `base` so the app works under the
 * GitHub Pages repository sub-path (e.g. /NDHU-math-family/).
 */
export function createAppRouter() {
  return createBrowserRouter(routes, { basename: import.meta.env.BASE_URL })
}
