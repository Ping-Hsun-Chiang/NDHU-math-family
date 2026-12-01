/**
 * Only allow in-app relative paths as post-login destinations, so a crafted
 * `?next=` can never send the user to another site.
 */
export function safeNextPath(value: string | null, fallback = '/portal'): string {
  if (!value) return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback
  return value
}
