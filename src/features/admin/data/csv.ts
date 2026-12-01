import Papa from 'papaparse'

/** Excel opens UTF-8 CSV correctly only with a byte-order mark. */
const BOM = String.fromCharCode(0xfeff)

export type CsvRow = Record<string, string>

export function parseCsv(text: string): { rows: CsvRow[]; columns: string[] } {
  const result = Papa.parse<CsvRow>(text.startsWith(BOM) ? text.slice(1) : text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
    transform: (v) => v.trim(),
  })
  return { rows: result.data, columns: result.meta.fields ?? [] }
}

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  return (
    BOM +
    Papa.unparse(
      { fields: columns, data: rows.map((r) => columns.map((c) => r[c] ?? '')) },
      { newline: '\r\n' },
    )
  )
}

export function download(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export const TEMPLATES = {
  families: { columns: ['id', 'name', 'description', 'is_active'] },
  members: { columns: ['id', 'ref', 'name', 'student_year', 'family', 'is_active'] },
  relationships: { columns: ['senior', 'junior'] },
} as const
