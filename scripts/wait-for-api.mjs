// `supabase db reset` restarts the API containers; wait until PostgREST and Auth
// answer again so tests never start against a half-started stack.
const API_URL = 'http://127.0.0.1:54321'
// Local stack key; CI passes the key reported by `supabase status`.
const ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
const checks = [`${API_URL}/rest/v1/public_stats?select=member_count`, `${API_URL}/auth/v1/health`]

const deadline = Date.now() + 120_000
for (const url of checks) {
  for (;;) {
    try {
      const response = await fetch(url, { headers: { apikey: ANON_KEY } })
      // Anything but a 5xx means the service is up.
      if (response.status < 500) break
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) {
      console.error(`Timed out waiting for ${url}`)
      process.exit(1)
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
}
console.log('Local Supabase API is ready.')
