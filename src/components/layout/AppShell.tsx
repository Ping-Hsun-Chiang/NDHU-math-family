import { Outlet, ScrollRestoration } from 'react-router'

import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'

export function AppShell() {
  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main-content"
        className="focus:bg-background sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:px-3 focus:py-2 focus:shadow"
      >
        跳至主要內容
      </a>
      <SiteHeader />
      <main id="main-content" className="flex flex-1 flex-col">
        <Outlet />
      </main>
      <SiteFooter />
      <ScrollRestoration />
    </div>
  )
}
