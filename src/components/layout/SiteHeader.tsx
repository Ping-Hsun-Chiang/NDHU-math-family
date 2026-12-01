import { Menu } from 'lucide-react'
import { useState } from 'react'
import { NavLink } from 'react-router'

import { AccountMenu } from '@/components/layout/AccountMenu'
import { SiteLogo } from '@/components/layout/SiteLogo'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { PUBLIC_NAV, SITE } from '@/config/site'
import { useMyAccount } from '@/features/auth/queries'
import { useSignOut } from '@/features/auth/use-sign-out'
import { cn } from '@/lib/utils'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(
    'rounded-md px-3 py-2 text-sm font-medium transition-colors',
    isActive
      ? 'bg-secondary text-secondary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  )
}

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { isSignedIn, account } = useMyAccount()
  const handleSignOut = useSignOut()
  const close = () => {
    setMobileOpen(false)
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <SiteLogo compact />

        <nav aria-label="主要導覽" className="hidden items-center gap-1 md:flex">
          {PUBLIC_NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <AccountMenu />

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="開啟選單">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle>{SITE.name}</SheetTitle>
              </SheetHeader>
              <nav aria-label="行動版導覽" className="flex flex-col gap-1 px-4">
                {PUBLIC_NAV.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={navLinkClass}
                    onClick={close}
                  >
                    {item.label}
                  </NavLink>
                ))}
                {isSignedIn ? (
                  <>
                    <NavLink to="/portal" className={navLinkClass} onClick={close}>
                      系友中心
                    </NavLink>
                    {account?.is_super_admin ? (
                      <NavLink to="/admin" className={navLinkClass} onClick={close}>
                        管理後台
                      </NavLink>
                    ) : null}
                    <button
                      type="button"
                      className={navLinkClass({ isActive: false })}
                      onClick={() => {
                        close()
                        void handleSignOut()
                      }}
                    >
                      <span className="block text-left">登出</span>
                    </button>
                  </>
                ) : (
                  <NavLink to="/login" className={navLinkClass} onClick={close}>
                    系友登入
                  </NavLink>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
