export const SITE = {
  name: '東華應數家族族譜',
  fullName: '國立東華大學應用數學系家族族譜暨系友傳承平台',
  shortName: '應數家族',
  department: '國立東華大學應用數學系',
  departmentUrl: 'https://am.ndhu.edu.tw/',
} as const

export interface NavItem {
  to: string
  label: string
  /** Match nested routes as active (e.g. /families/:id). */
  end?: boolean
}

export const PUBLIC_NAV: readonly NavItem[] = [
  { to: '/', label: '首頁', end: true },
  { to: '/families', label: '家族' },
  { to: '/tree', label: '族譜' },
  { to: '/members', label: '系友名錄' },
  { to: '/feedback', label: '資料更正' },
]
