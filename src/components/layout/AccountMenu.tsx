import { LayoutDashboard, LogIn, LogOut, UserRound } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useMyAccount } from '@/features/auth/queries'
import { useSignOut } from '@/features/auth/use-sign-out'

export function AccountMenu() {
  const { isSignedIn, session, account } = useMyAccount()
  const handleSignOut = useSignOut()

  if (!isSignedIn) {
    return (
      <Button asChild variant="outline" size="sm" className="hidden md:inline-flex">
        <Link to="/login">
          <LogIn />
          系友登入
        </Link>
      </Button>
    )
  }

  const label = account?.member?.name ?? session?.user.email ?? '我的帳號'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="hidden max-w-48 md:inline-flex">
          <UserRound />
          <span className="truncate">{label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
          {session?.user.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/portal">
            <UserRound />
            系友中心
          </Link>
        </DropdownMenuItem>
        {account?.is_super_admin ? (
          <DropdownMenuItem asChild>
            <Link to="/admin">
              <LayoutDashboard />
              管理後台
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            void handleSignOut()
          }}
        >
          <LogOut />
          登出
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
