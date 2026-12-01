import { Link } from 'react-router'

import { PUBLIC_NAV, SITE } from '@/config/site'

export function SiteFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="bg-muted/60 mt-auto border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div className="space-y-2">
          <p className="text-primary font-semibold">{SITE.name}</p>
          <p className="text-muted-foreground text-sm">{SITE.fullName}</p>
        </div>

        <nav aria-label="頁尾導覽" className="space-y-2">
          <p className="text-sm font-medium">瀏覽</p>
          <ul className="text-muted-foreground grid grid-cols-2 gap-1 text-sm">
            {PUBLIC_NAV.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="hover:text-foreground">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="text-muted-foreground space-y-2 text-sm">
          <p className="text-foreground font-medium">系所</p>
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
      <div className="text-muted-foreground border-t py-4 text-center text-xs">
        © {year} {SITE.department}
      </div>
    </footer>
  )
}
