/**
 * Content-Security-Policy for the production build. GitHub Pages cannot send
 * response headers, so the policy is delivered as a <meta> tag.
 * (frame-ancestors is not supported in <meta>; Pages also cannot set it.)
 */
export function buildCsp(supabaseUrl: string | undefined): string {
  let supabase: string[] = []
  if (supabaseUrl) {
    try {
      const origin = new URL(supabaseUrl).origin
      supabase = [origin, origin.replace(/^http/, 'ws')]
    } catch {
      supabase = []
    }
  }
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    // React Flow and Radix position elements with inline style attributes.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...supabase.slice(0, 1)],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...supabase],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  }
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ')
}
