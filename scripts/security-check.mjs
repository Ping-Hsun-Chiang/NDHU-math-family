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
const ANON_KEY = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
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
      const code = /\b(\d{6})\b/.exec(detail.Text)?.[1]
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

await check('cannot read the members base table', async () => {
  expectDenied(await anon.from('members').select('*').limit(1))
})
await check('cannot read private info, roles, requests or logs', async () => {
  for (const table of [
    'member_private_info',
    'user_roles',
    'member_account_bindings',
    'account_binding_requests',
    'member_change_requests',
    'relationship_change_requests',
    'admin_logs',
  ]) {
    expectDenied(await anon.from(table).select('*').limit(1))
  }
})
await check('public_members exposes only whitelisted columns', async () => {
  const { data, error } = await anon.from('public_members').select('*').limit(1)
  assert.equal(error, null)
  assert.deepEqual(Object.keys(data[0]).sort(), [
    'created_at',
    'family_id',
    'family_name',
    'id',
    'introduction',
    'name',
    'photo_url',
    'student_year',
  ])
})
await check('hidden optional fields are null for every public member', async () => {
  const { data } = await anon.from('public_members').select('photo_url, introduction')
  // The seed never opts anyone in, so every optional field must be hidden.
  assert.ok(data.length > 0)
  assert.ok(data.every((m) => m.photo_url === null && m.introduction === null))
})
await check('cannot write official data', async () => {
  expectDenied(await anon.from('families').insert({ name: 'hack' }))
  expectDenied(
    await anon.from('relationships').delete().neq('id', '00000000-0000-0000-0000-000000000000'),
  )
})
await check('cannot call member or admin RPCs', async () => {
  expectDenied(
    await anon.rpc('submit_binding_request', { p_member_id: crypto.randomUUID(), p_message: 'x' }),
  )
  expectDenied(await anon.rpc('admin_export_backup'))
  expectDenied(await anon.rpc('admin_list_accounts'))
})
await check('cannot list or download photos that are not public', async () => {
  const { data } = await anon.storage.from('member-photos').list('', { limit: 100 })
  assert.equal((data ?? []).length, 0)
})

console.log('\nSigned-up but unverified account')
const newcomer = await signedIn('security-newcomer@example.test')
await check('is not a verified member and cannot submit changes', async () => {
  const { data } = await newcomer.rpc('is_verified_member')
  assert.equal(data, false)
  const res = await newcomer.rpc('submit_member_change_request', {
    p_proposed: { name: 'x' },
    p_reason: 'x',
  })
  assert.equal(res.error?.message, 'NOT_VERIFIED')
})
await check('setting role in user_metadata grants nothing', async () => {
  await newcomer.auth.updateUser({ data: { role: 'super_admin', is_super_admin: true } })
  await newcomer.auth.refreshSession()
  const { data } = await newcomer.rpc('is_super_admin')
  assert.equal(data, false)
  expectDenied(await newcomer.rpc('admin_export_backup'))
})
await check('cannot grant itself a role or binding', async () => {
  const { data: user } = await newcomer.auth.getUser()
  expectDenied(
    await newcomer.from('user_roles').insert({ user_id: user.user.id, role: 'super_admin' }),
  )
})

console.log('\nVerified member')
const member = await signedIn('member@example.test')
await check('reads only its own member row', async () => {
  const { data, error } = await member.from('members').select('id')
  assert.equal(error, null)
  assert.equal(data.length, 1)
})
await check('cannot update or delete official data', async () => {
  const update = await member
    .from('members')
    .update({ name: 'hacked' })
    .neq('id', '00000000-0000-0000-0000-000000000000')
    .select()
  assert.equal(update.data?.length ?? 0, 0)
  const del = await member
    .from('relationships')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000')
    .select()
  assert.equal(del.data?.length ?? 0, 0)
  expectDenied(
    await member
      .from('relationships')
      .insert({ senior_id: crypto.randomUUID(), junior_id: crypto.randomUUID() }),
  )
})
await check('cannot change auth_user_id, roles or request status', async () => {
  expectDenied(
    await member.from('members').update({ auth_user_id: crypto.randomUUID() }).eq('name', 'x'),
  )
  expectDenied(
    await member.from('user_roles').update({ role: 'super_admin' }).neq('role', 'super_admin'),
  )
  expectDenied(
    await member
      .from('member_change_requests')
      .update({ status: 'approved' })
      .eq('status', 'pending'),
  )
})
await check('cannot run admin RPCs', async () => {
  const res = await member.rpc('admin_list_accounts')
  assert.equal(res.error?.message, 'FORBIDDEN')
})
await check('cannot upload into another user folder', async () => {
  const res = await member.storage
    .from('member-photos')
    .upload(
      `${crypto.randomUUID()}/x.png`,
      new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
    )
  assert.ok(res.error, 'upload into a foreign folder must fail')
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
