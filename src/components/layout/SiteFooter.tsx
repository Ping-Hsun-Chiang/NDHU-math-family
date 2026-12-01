import { Link } from 'react-router'

import { PUBLIC_NAV, SITE } from '@/config/site'

export function SiteFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="mt-auto border-t bg-muted/60">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div className="space-y-2">
          <p className="font-semibold text-primary">{SITE.name}</p>
          <p className="text-sm text-muted-foreground">{SITE.fullName}</p>
        </div>

        <nav aria-label="頁尾導覽" className="space-y-2">
          <p className="text-sm font-medium">瀏覽</p>
          <ul className="grid grid-cols-2 gap-1 text-sm text-muted-foreground">
            {PUBLIC_NAV.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="hover:text-foreground">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-2 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">系所</p>
          <a
            href={SITE.departmentUrl}
            target="_blank"
            rel="noreferrer"
            className="hover:text-foreground"
          >
            {SITE.department}
          </a>
          <p>資料更正請登入後提出申請，經管理員審核後更新。</p>
        </div>
      </div>
      <div className="border-t py-4 text-center text-xs text-muted-foreground">
        © {year} {SITE.department}
      </div>
    </footer>
  )
}
