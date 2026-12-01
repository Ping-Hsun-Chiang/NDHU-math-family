import type { CsvRow } from '@/features/admin/data/csv'
import { isUuid } from '@/features/public/api'

/** Minimal view of the current official data used to validate an import. */
export interface ExistingData {
  families: { id: string; name: string }[]
  members: {
    id: string
    name: string
    student_year: number
    family_id: string
    deleted_at: string | null
  }[]
  relationships: { senior_id: string; junior_id: string }[]
}

export interface ImportFiles {
  families: CsvRow[]
  members: CsvRow[]
  relationships: CsvRow[]
}

export interface ImportIssue {
  file: 'families.csv' | 'members.csv' | 'relationships.csv'
  /** Spreadsheet row number (header is row 1). */
  row: number
  message: string
}

export interface ImportPayload {
  families: { id?: string; name: string; description?: string; is_active?: boolean }[]
  members: {
    id?: string
    ref?: string
    name: string
    student_year: string
    family: string
    is_active?: boolean
  }[]
  relationships: { senior: string; junior: string }[]
}

export interface ImportValidation {
  errors: ImportIssue[]
  warnings: ImportIssue[]
  payload: ImportPayload
  summary: { families: number; members: number; relationships: number }
}

function parseBool(value: string | undefined): boolean | undefined {
  if (value === undefined || value === '') return undefined
  const v = value.toLowerCase()
  if (['true', '1', 'yes', 'y', '是'].includes(v)) return true
  if (['false', '0', 'no', 'n', '否'].includes(v)) return false
  return undefined
}

interface Node {
  key: string
  name: string
  year: number
  familyKey: string
}

/**
 * Pre-import checks shown in the preview. The database performs the same
 * checks again inside one transaction, so this is for clear feedback only.
 */
export function validateImport(files: ImportFiles, existing: ExistingData): ImportValidation {
  const errors: ImportIssue[] = []
  const warnings: ImportIssue[] = []
  const payload: ImportPayload = { families: [], members: [], relationships: [] }

  // Families -----------------------------------------------------------------
  const familyIdByName = new Map(existing.families.map((f) => [f.name, f.id]))
  const familyKeys = new Set(existing.families.map((f) => f.id))
  const seenFamilyNames = new Set<string>()
  files.families.forEach((row, i) => {
    const line = i + 2
    const name = row.name ?? ''
    if (!name) {
      errors.push({ file: 'families.csv', row: line, message: '缺少家族名稱（name）' })
      return
    }
    if (name.length > 50)
      errors.push({ file: 'families.csv', row: line, message: '家族名稱超過 50 字' })
    if (seenFamilyNames.has(name)) {
      errors.push({ file: 'families.csv', row: line, message: `家族「${name}」重複` })
    }
    seenFamilyNames.add(name)
    if (row.id && !existing.families.some((f) => f.id === row.id)) {
      errors.push({ file: 'families.csv', row: line, message: `找不到 id 為 ${row.id} 的家族` })
    }
    const isActive = parseBool(row.is_active)
    if (row.is_active && isActive === undefined) {
      errors.push({ file: 'families.csv', row: line, message: 'is_active 只能是 true 或 false' })
    }
    if (!row.id && familyIdByName.has(name)) {
      warnings.push({
        file: 'families.csv',
        row: line,
        message: `家族「${name}」已存在，將更新其資料`,
      })
    }
    familyKeys.add(`name:${name}`)
    payload.families.push({
      ...(row.id ? { id: row.id } : {}),
      name,
      ...(row.description ? { description: row.description } : {}),
      ...(isActive === undefined ? {} : { is_active: isActive }),
    })
  })

  const resolveFamily = (value: string): string | null => {
    if (isUuid(value) && existing.families.some((f) => f.id === value)) return value
    const id = familyIdByName.get(value)
    if (id) return id
    if (familyKeys.has(`name:${value}`)) return `name:${value}`
    return null
  }

  // Members --------------------------------------------------------------------
  const nodes = new Map<string, Node>()
  for (const m of existing.members) {
    if (m.deleted_at) continue
    nodes.set(m.id, { key: m.id, name: m.name, year: m.student_year, familyKey: m.family_id })
  }
  const existingSignature = new Set(
    existing.members
      .filter((m) => !m.deleted_at)
      .map((m) => `${m.name}|${m.student_year}|${m.family_id}`),
  )
  const fileSignature = new Map<string, number>()
  const refs = new Map<string, string>()

  files.members.forEach((row, i) => {
    const line = i + 2
    const name = row.name ?? ''
    const yearText = row.student_year ?? ''
    const year = Number(yearText)
    let ok = true
    if (!name) {
      errors.push({ file: 'members.csv', row: line, message: '缺少姓名（name）' })
      ok = false
    } else if (name.length > 50) {
      errors.push({ file: 'members.csv', row: line, message: '姓名超過 50 字' })
      ok = false
    }
    if (!/^\d{1,3}$/.test(yearText) || year < 1 || year > 200) {
      errors.push({
        file: 'members.csv',
        row: line,
        message: '級別（student_year）需為 1–200 的整數',
      })
      ok = false
    }
    const familyKey = resolveFamily(row.family ?? '')
    if (!familyKey) {
      errors.push({ file: 'members.csv', row: line, message: `找不到家族「${row.family ?? ''}」` })
      ok = false
    }
    if (row.id && !existing.members.some((m) => m.id === row.id)) {
      errors.push({ file: 'members.csv', row: line, message: `找不到 id 為 ${row.id} 的系友` })
      ok = false
    }
    if (row.ref) {
      if (refs.has(row.ref)) {
        errors.push({ file: 'members.csv', row: line, message: `代號（ref）「${row.ref}」重複` })
        ok = false
      }
      if (isUuid(row.ref)) {
        errors.push({ file: 'members.csv', row: line, message: 'ref 不可使用 UUID 格式' })
        ok = false
      }
    }
    const isActive = parseBool(row.is_active)
    if (row.is_active && isActive === undefined) {
      errors.push({ file: 'members.csv', row: line, message: 'is_active 只能是 true 或 false' })
      ok = false
    }
    if (!ok || !familyKey) return

    const signature = `${name}|${year}|${familyKey}`
    if (!row.id && existingSignature.has(signature)) {
      warnings.push({
        file: 'members.csv',
        row: line,
        message: `資料庫已有同名同級同家族的「${name}」，將新增另一位；若是同一人請填入 id`,
      })
    }
    const previous = fileSignature.get(signature)
    if (previous !== undefined) {
      warnings.push({
        file: 'members.csv',
        row: line,
        message: `與第 ${previous} 列同名同級同家族，請確認是否重複`,
      })
    }
    fileSignature.set(signature, line)

    const key = row.id ?? (row.ref ? `ref:${row.ref}` : `row:${line}`)
    if (row.ref) refs.set(row.ref, key)
    nodes.set(key, { key, name, year, familyKey })
    payload.members.push({
      ...(row.id ? { id: row.id } : {}),
      ...(row.ref ? { ref: row.ref } : {}),
      name,
      student_year: yearText,
      family: row.family ?? '',
      ...(isActive === undefined ? {} : { is_active: isActive }),
    })
  })

  // Relationships ----------------------------------------------------------------
  const edges = new Map<string, Set<string>>()
  const addEdge = (from: string, to: string) => {
    const set = edges.get(from) ?? new Set<string>()
    set.add(to)
    edges.set(from, set)
  }
  for (const r of existing.relationships) addEdge(r.senior_id, r.junior_id)
  const existingPairs = new Set(existing.relationships.map((r) => `${r.senior_id}>${r.junior_id}`))

  const reaches = (from: string, target: string): boolean => {
    const stack = [from]
    const seen = new Set<string>()
    while (stack.length > 0) {
      const id = stack.pop()
      if (id === undefined) break
      if (id === target) return true
      if (seen.has(id)) continue
      seen.add(id)
      for (const next of edges.get(id) ?? []) stack.push(next)
    }
    return false
  }

  const resolveMember = (value: string): string | null => {
    if (refs.has(value)) return refs.get(value) ?? null
    if (nodes.has(value)) return value
    return null
  }

  files.relationships.forEach((row, i) => {
    const line = i + 2
    const seniorKey = resolveMember(row.senior ?? '')
    const juniorKey = resolveMember(row.junior ?? '')
    if (!seniorKey) {
      errors.push({
        file: 'relationships.csv',
        row: line,
        message: `找不到學長姐「${row.senior ?? ''}」`,
      })
    }
    if (!juniorKey) {
      errors.push({
        file: 'relationships.csv',
        row: line,
        message: `找不到學弟妹「${row.junior ?? ''}」`,
      })
    }
    if (!seniorKey || !juniorKey) return
    const senior = nodes.get(seniorKey)
    const junior = nodes.get(juniorKey)
    if (!senior || !junior) return
    if (seniorKey === juniorKey) {
      errors.push({ file: 'relationships.csv', row: line, message: '不能將自己設為自己的直屬' })
      return
    }
    if (senior.familyKey !== junior.familyKey) {
      errors.push({
        file: 'relationships.csv',
        row: line,
        message: `${senior.name} 與 ${junior.name} 不同家族，不可建立直屬關係`,
      })
      return
    }
    if (senior.year >= junior.year) {
      errors.push({
        file: 'relationships.csv',
        row: line,
        message: `${senior.name}（${senior.year} 級）必須早於 ${junior.name}（${junior.year} 級）`,
      })
      return
    }
    if (existingPairs.has(`${seniorKey}>${juniorKey}`) || edges.get(seniorKey)?.has(juniorKey)) {
      warnings.push({ file: 'relationships.csv', row: line, message: '這筆直屬關係已存在，將略過' })
      return
    }
    if (reaches(juniorKey, seniorKey)) {
      errors.push({ file: 'relationships.csv', row: line, message: '此直屬關係會形成循環' })
      return
    }
    addEdge(seniorKey, juniorKey)
    payload.relationships.push({ senior: row.senior ?? '', junior: row.junior ?? '' })
  })

  return {
    errors,
    warnings,
    payload,
    summary: {
      families: payload.families.length,
      members: payload.members.length,
      relationships: payload.relationships.length,
    },
  }
}
