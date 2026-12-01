// Turns a JSON backup (admin page → 匯入匯出與備份 → 完整備份) into a SQL script
// that restores the official data. Run the generated SQL in the Supabase SQL
// Editor (or psql) as the project owner.
//
//   node scripts/restore-backup.mjs backup.json > restore.sql             # merge
//   node scripts/restore-backup.mjs backup.json --replace > restore.sql   # replace
//
// Merge (default): inserts rows whose id does not exist yet; existing rows are kept.
// Replace: deletes official data first (families, members, private info,
// relationships and everything that references them), then inserts the backup.
//
// Account-related tables (roles, bindings, requests) reference auth.users, which
// is not part of the JSON backup. They are restored only for users that still
// exist, so bindings can be re-created after accounts are restored.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { replace: { type: 'boolean', default: false } },
})

const file = positionals[0]
if (!file) {
  console.error('Usage: node scripts/restore-backup.mjs <backup.json> [--replace]')
  process.exit(1)
}

const backup = JSON.parse(readFileSync(file, 'utf8'))
if (backup.format !== 'ndhu-math-family-backup' || backup.version !== 1) {
  console.error('Not a supported NDHU math family backup file.')
  process.exit(1)
}

/** Dollar-quote JSON with a tag that cannot appear inside the data. */
function literal(rows) {
  const json = JSON.stringify(rows)
  let tag = 'backup'
  while (json.includes(`$${tag}$`)) tag += '_x'
  return `$${tag}$${json}$${tag}$::jsonb`
}

const t = backup.tables
// Account links are re-attached only if the auth user still exists.
const members = t.members.map((m) => ({ ...m, auth_user_id: null }))

const lines = [
  `-- Restore generated ${new Date().toISOString()} from a backup exported at ${backup.exported_at}`,
  `-- Mode: ${values.replace ? 'REPLACE (existing official data will be deleted)' : 'MERGE (only missing rows are added)'}`,
  'begin;',
  "set local app.skip_row_audit = 'on';",
]

if (values.replace) {
  lines.push(
    'delete from public.relationships;',
    'delete from public.member_private_info;',
    'delete from public.members;',
    'delete from public.families;',
  )
}

const insert = (table, rows, conflict = '(id)') =>
  `insert into public.${table} select * from jsonb_populate_recordset(null::public.${table}, ${literal(rows)}) on conflict ${conflict} do nothing;`

lines.push(
  insert('families', t.families),
  insert('members', members),
  insert('member_private_info', t.member_private_info, '(member_id)'),
  // Insert relationships oldest first so integrity triggers see seniors before juniors.
  insert('relationships', t.relationships),
  // Account tables: only for users that exist in this project.
  `insert into public.user_roles select r.* from jsonb_populate_recordset(null::public.user_roles, ${literal(t.user_roles)}) r where exists (select 1 from auth.users u where u.id = r.user_id) on conflict (user_id) do nothing;`,
  `insert into public.member_account_bindings select b.* from jsonb_populate_recordset(null::public.member_account_bindings, ${literal(t.member_account_bindings)}) b where exists (select 1 from auth.users u where u.id = b.user_id) and exists (select 1 from public.members m where m.id = b.member_id) on conflict do nothing;`,
  "insert into public.admin_logs (action, target_type, new_data) values ('restore_backup', 'import', " +
    `jsonb_build_object('exported_at', '${backup.exported_at}', 'mode', '${values.replace ? 'replace' : 'merge'}'));`,
  'commit;',
  '',
  '-- Verify:',
  'select (select count(*) from public.families) as families, (select count(*) from public.members) as members, (select count(*) from public.relationships) as relationships;',
)

process.stdout.write(lines.join('\n') + '\n')
