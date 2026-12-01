import {
  ClipboardCheck,
  DatabaseBackup,
  GitFork,
  History,
  LayoutDashboard,
  Link2,
  Network,
  Users,
} from 'lucide-react'
import { NavLink, Outlet } from 'react-router'

import { RequireSuperAdmin } from '@/features/auth/guards'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/admin', label: '系統總覽', icon: LayoutDashboard, end: true },
  { to: '/admin/reviews', label: '審核中心', icon: ClipboardCheck },
  { to: '/admin/members', label: '人員管理', icon: Users },
  { to: '/admin/families', label: '家族管理', icon: Network },
  { to: '/admin/relationships', label: '直屬關係', icon: GitFork },
  { to: '/admin/accounts', label: '帳號綁定', icon: Link2 },
  { to: '/admin/data', label: '匯入匯出與備份', icon: DatabaseBackup },
  { to: '/admin/logs', label: '操作紀錄', icon: History },
]

export default function AdminLayout() {
  return (
    <RequireSuperAdmin>
      {() => (
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
          <nav
            aria-label="管理後台"
            className="-mx-4 flex gap-1 overflow-x-auto border-b px-4 pb-2 lg:mx-0 lg:w-52 lg:shrink-0 lg:flex-col lg:border-r lg:border-b-0 lg:px-0 lg:pr-4"
          >
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
                    isActive
                      ? 'bg-secondary text-secondary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                <Icon className="size-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="min-w-0 flex-1">
            <Outlet />
          </div>
        </div>
      )}
    </RequireSuperAdmin>
  )
}
