/** 112 -> "112 級" */
export function formatYear(year: number): string {
  return `${year} 級`
}

/** Range of 級 such as "100–113 級"; a single year collapses to "112 級". */
export function formatYearRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return '尚無資料'
  return min === max ? formatYear(min) : `${min}–${max} 級`
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-TW').format(value)
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('zh-TW', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Taipei',
  }).format(new Date(value))
}

/** First character of a name for avatar fallbacks. */
export function initialOf(name: string): string {
  return Array.from(name.trim())[0] ?? '?'
}
