// Turns a JSON backup (admin page → 匯入匯出與備份 → 完整備份) into a SQL script
// that restores the official data. Run the generated SQL in the Supabase SQL
// Editor (or psql) as the project owner.
//
//   node scripts/restore-backup.mjs backup.json > restore.sql             # merge
//   node scripts/restore-backup.mjs backup.json --replace > restore.sql   # replace
//
// Merge (default): inserts rows whose id does not exist yet; existing rows are kept.
// Replace: deletes members and relationships first, then inserts the backup.
//
// The 13 families always exist; their names and descriptions are restored by
// family number, and members are re-attached to the family with the same number.
//
// Admin accounts live in auth.users, which is not part of the JSON backup; admin
// rights are restored only for users that still exist in the project.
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
if (backup.format !== 'ndhu-math-family-backup' || backup.version !== 2) {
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

const lines = [
  `-- Restore generated ${new Date().toISOString()} from a backup exported at ${backup.exported_at}`,
  `-- Mode: ${values.replace ? 'REPLACE (existing official data will be deleted)' : 'MERGE (only missing rows are added)'}`,
  'begin;',
  "set local app.skip_row_audit = 'on';",
  // Keep feedback rows as exported: no rate limit, no notification emails.
  "set local app.restoring = 'on';",
]

if (values.replace) {
  lines.push('delete from public.relationships;', 'delete from public.members;')
}

const insert = (table, rows, conflict = '(id)') =>
  `insert into public.${table} select * from jsonb_populate_recordset(null::public.${table}, ${literal(rows)}) on conflict ${conflict} do nothing;`

lines.push(
  `update public.families f set name = b.name, description = b.description from jsonb_populate_recordset(null::public.families, ${literal(t.families)}) b where f.position = b.position;`,
  `insert into public.members (id, name, student_year, family_id, created_at, updated_at) select m.id, m.name, m.student_year, f.id, m.created_at, m.updated_at from jsonb_populate_recordset(null::public.members, ${literal(t.members)}) m join jsonb_populate_recordset(null::public.families, ${literal(t.families)}) bf on bf.id = m.family_id join public.families f on f.position = bf.position on conflict (id) do nothing;`,
  // Oldest first so integrity triggers see seniors before juniors.
  insert('relationships', t.relationships),
  insert(
    'feedback',
    t.feedback.map((f) => ({ ...f, handled_by: null })),
  ),
  `insert into public.admins select a.* from jsonb_populate_recordset(null::public.admins, ${literal(t.admins)}) a where exists (select 1 from auth.users u where u.id = a.user_id) on conflict (user_id) do nothing;`,
  "insert into public.admin_logs (action, target_type, new_data) values ('restore_backup', 'import', " +
    `jsonb_build_object('exported_at', '${backup.exported_at}', 'mode', '${values.replace ? 'replace' : 'merge'}'));`,
  'commit;',
  '',
  '-- Verify:',
  'select (select count(*) from public.families) as families, (select count(*) from public.members) as members, (select count(*) from public.relationships) as relationships;',
)

process.stdout.write(lines.join('\n') + '\n')
