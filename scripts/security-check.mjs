// REST-level penetration checks against the LOCAL Supabase stack.
//
// Unlike the pgTAP tests (which run inside Postgres), this script talks to the
// public HTTP API exactly like an attacker would: with the anon key, and with
// real sessions obtained through the email-code login (codes read from Mailpit).
//
// Usage: npm run db:start && npm run build && npm run test:security (resets the local DB first)
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { createClient } from '@supabase/supabase-js'

const API_URL = 'http://127.0.0.1:54321'
// Local stack key; CI passes the key reported by `supabase status`.
const ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
const MAILPIT = 'http://127.0.0.1:54324'

const results = []
async function check(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`  ✓ ${name}`)
  } catch (error) {
    results.push({ name, ok: false })
    console.log(`  ✗ ${name}\n      ${error instanceof Error ? error.message : String(error)}`)
  }
}

const client = () =>
  createClient(API_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

async function latestCode(address, after) {
  for (let i = 0; i < 30; i += 1) {
    const list = await (await fetch(`${MAILPIT}/api/v1/messages?limit=50`)).json()
    const message = list.messages.find(
      (m) =>
        m.To.some((t) => t.Address === address) && new Date(m.Created).getTime() >= after - 1000,
    )
    if (message) {
      const detail = await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()
      const code = /\b(\d{6,10})\b/.exec(detail.Text)?.[1]
      if (code) return code
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`no code for ${address}`)
}

async function signedIn(email) {
  const supabase = client()
  const started = Date.now()
  const { error } = await supabase.auth.signInWithOtp({ email })
  if (error) throw error
  const token = await latestCode(email, started)
  const verified = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (verified.error) throw verified.error
  return supabase
}

/** Expect PostgREST to refuse (permission error) or to affect nothing. */
function expectDenied({ error }) {
  assert.ok(error, 'expected an error but the request succeeded')
  assert.ok(
    ['42501', 'PGRST301', '401'].includes(String(error.code)) ||
      /permission|FORBIDDEN|NOT_/i.test(error.message),
    `unexpected error ${error.code} ${error.message}`,
  )
}

console.log('\nAnonymous visitor')
const anon = client()

await check('cannot read the base tables', async () => {
  for (const table of [
    'families',
    'members',
    'relationships',
    'admins',
    'feedback',
    'admin_logs',
  ]) {
    expectDenied(await anon.from(table).select('*').limit(1))
  }
})
await check('public_members exposes only name, 級 and family', async () => {
  const { data, error } = await anon.from('public_members').select('*').limit(1)
  assert.equal(error, null)
  assert.deepEqual(Object.keys(data[0]).sort(), [
    'created_at',
    'family_id',
    'family_name',
    'id',
    'name',
    'student_year',
  ])
})
await check('cannot write official data', async () => {
  expectDenied(await anon.from('families').insert({ name: 'hack' }))
  expectDenied(
    await anon
      .from('members')
      .update({ name: 'hack' })
      .neq('id', '00000000-0000-0000-0000-000000000000'),
  )
  expectDenied(
    await anon.from('relationships').delete().neq('id', '00000000-0000-0000-0000-000000000000'),
  )
})
await check('can send feedback but cannot read it back or mark it handled', async () => {
  const sent = await anon.from('feedback').insert({ message: 'security check' })
  assert.equal(sent.error, null)
  expectDenied(await anon.from('feedback').select('*'))
  expectDenied(await anon.from('feedback').insert({ message: 'x', status: 'done' }))
})
await check('cannot call admin functions or grant admin', async () => {
  expectDenied(await anon.rpc('admin_export_backup'))
  expectDenied(await anon.rpc('admin_import_batch', { p_payload: {} }))
  expectDenied(await anon.from('admins').insert({ user_id: crypto.randomUUID() }))
})

console.log('\nSign-up attempts')
await check('nobody can register an account with an email code', async () => {
  const { error } = await client().auth.signInWithOtp({
    email: `intruder-${Date.now()}@example.test`,
    options: { shouldCreateUser: true },
  })
  assert.ok(error, 'sign-up should be refused')
})
await check('nobody can register with a password and a forged role', async () => {
  const { error } = await client().auth.signUp({
    email: `intruder2-${Date.now()}@example.test`,
    password: 'Very-long-password-123',
    options: { data: { role: 'admin', is_admin: true } },
  })
  assert.ok(error, 'password sign-up should be refused too')
})

console.log('\nAdmin')
const admin = await signedIn('admin@example.test')
await check('admin is recognised from the database', async () => {
  const { data } = await admin.rpc('is_admin')
  assert.equal(data, true)
})
await check('admin can read feedback and data', async () => {
  const feedback = await admin.from('feedback').select('id').limit(1)
  assert.equal(feedback.error, null)
  assert.ok(feedback.data.length > 0)
  const members = await admin.from('members').select('id').limit(1)
  assert.equal(members.error, null)
})
await check('admin changes still obey the data rules', async () => {
  const { data: pair } = await admin.from('relationships').select('senior_id, junior_id').limit(1)
  const res = await admin
    .from('relationships')
    .insert({ senior_id: pair[0].junior_id, junior_id: pair[0].senior_id })
  assert.ok(res.error, 'a reversed relationship (later 級 as senior) must be rejected')
})

console.log('\nBuilt frontend')
await check('no secret / service-role key is shipped in dist', async () => {
  const dist = resolve(import.meta.dirname, '..', 'dist', 'assets')
  for (const file of readdirSync(dist)) {
    const text = readFileSync(join(dist, file), 'utf8')
    // An actual secret key, not the prefix the env guard checks against.
    assert.ok(!/sb_secret_[A-Za-z0-9_-]{16,}/.test(text), `${file} contains an sb_secret_ key`)
    for (const jwt of text.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) {
      const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())
      assert.notEqual(payload.role, 'service_role', `${file} contains a service_role JWT`)
    }
  }
})

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
