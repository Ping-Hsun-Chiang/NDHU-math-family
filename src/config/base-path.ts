/** Ensure a base path starts and ends with a slash, e.g. "repo" → "/repo/". */
export function normalizeBasePath(value: string): string {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, '')
  return trimmed === '' ? '/' : `/${trimmed}/`
}
