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

// In CI, Auth can start before the custom email template is served and send
// the default email (no 6-digit code). With WAIT_FOR_MAIL_TEMPLATE=1, request a
// code for the local admin until the delivered email contains one.
if (process.env.WAIT_FOR_MAIL_TEMPLATE === '1') {
  const MAILPIT = 'http://127.0.0.1:54324'
  const email = 'admin@example.test'
  let ready = false
  while (!ready && Date.now() < deadline) {
    const started = Date.now()
    await fetch(`${API_URL}/auth/v1/otp`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, create_user: false }),
    })
    for (let i = 0; i < 10 && !ready; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      const list = await (await fetch(`${MAILPIT}/api/v1/messages?limit=5`)).json()
      const message = list.messages.find(
        (m) =>
          m.To.some((t) => t.Address === email) && new Date(m.Created).getTime() >= started - 1000,
      )
      if (message) {
        const detail = await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()
        ready = /\b\d{6,10}\b/.test(detail.Text)
        if (!ready) break
      }
    }
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 5000))
  }
  if (!ready) {
    console.error('Timed out waiting for the email template with the sign-in code.')
    process.exit(1)
  }
  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' })
  console.log('Email template with sign-in code is ready.')
}
