import type { CsvRow } from '@/features/admin/data/csv'
import { isUuid } from '@/features/public/api'

/** Minimal view of the current official data used to validate an import. */
export interface ExistingData {
  families: { id: string; name: string; position: number }[]
  members: {
    id: string
    name: string
    student_year: number
    family_id: string
  }[]
  relationships: { senior_id: string; junior_id: string }[]
}

export interface ImportFiles {
  members: CsvRow[]
  relationships: CsvRow[]
}

export interface ImportIssue {
  file: 'members.csv' | 'relationships.csv'
  /** Spreadsheet row number (header is row 1). */
  row: number
  message: string
}

export interface ImportPayload {
  members: {
    id?: string
    ref?: string
    name: string
    student_year: string
    family: string
  }[]
  relationships: { senior: string; junior: string }[]
}

export interface ImportValidation {
  errors: ImportIssue[]
  warnings: ImportIssue[]
  payload: ImportPayload
  summary: { members: number; relationships: number }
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
  const payload: ImportPayload = { members: [], relationships: [] }

  // Families are fixed (13); a member's family is given by name, number or id.
  const resolveFamily = (value: string): string | null => {
    const byId = existing.families.find((f) => f.id === value)
    if (byId) return byId.id
    const byName = existing.families.find((f) => f.name === value)
    if (byName) return byName.id
    const byPosition = existing.families.find((f) => String(f.position) === value)
    return byPosition ? byPosition.id : null
  }

  // Members --------------------------------------------------------------------
  const nodes = new Map<string, Node>()
  for (const m of existing.members) {
    nodes.set(m.id, { key: m.id, name: m.name, year: m.student_year, familyKey: m.family_id })
  }
  const existingSignature = new Set(
    existing.members.map((m) => `${m.name}|${m.student_year}|${m.family_id}`),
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
      members: payload.members.length,
      relationships: payload.relationships.length,
    },
  }
}
