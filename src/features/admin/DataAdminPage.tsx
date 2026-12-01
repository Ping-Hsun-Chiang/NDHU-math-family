import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Download, FileUp, Loader2, Upload } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { PageHeader } from '@/components/common/PageHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { exportBackup, importBatch, type ImportResult } from '@/features/admin/admin-api'
import { type CsvRow, download, parseCsv, TEMPLATES, toCsv } from '@/features/admin/data/csv'
import {
  type ImportFiles,
  type ImportValidation,
  validateImport,
} from '@/features/admin/data/validate-import'
import { adminKeys } from '@/features/admin/keys'
import { toUserMessage } from '@/lib/errors'

type FileKey = keyof ImportFiles

const FILE_LABEL: Record<FileKey, string> = {
  families: 'families.csv（家族）',
  members: 'members.csv（人員）',
  relationships: 'relationships.csv（直屬關係）',
}

const COLUMN_HELP: Record<FileKey, string> = {
  families: 'id（更新既有家族時填）、name（必填）、description、is_active（true / false）',
  members:
    'id（更新既有系友時填）、ref（本批次代號，供 relationships.csv 引用）、name、student_year（民國年級別）、family（家族名稱或 id）、is_active',
  relationships: 'senior、junior：填系友 id 或 members.csv 的 ref',
}

function timestamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
}

export default function DataAdminPage() {
  const queryClient = useQueryClient()
  const [files, setFiles] = useState<Partial<Record<FileKey, { name: string; rows: CsvRow[] }>>>({})
  const [validation, setValidation] = useState<ImportValidation | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  const preview = useMutation({
    mutationFn: async () => {
      const backup = await exportBackup()
      return validateImport(
        {
          families: files.families?.rows ?? [],
          members: files.members?.rows ?? [],
          relationships: files.relationships?.rows ?? [],
        },
        backup.tables,
      )
    },
    onSuccess: setValidation,
    onError: (e) => toast.error(toUserMessage(e)),
  })

  const submit = useMutation({
    mutationFn: () => {
      if (!validation) throw new Error('missing validation')
      return importBatch(validation.payload)
    },
    onSuccess: async (data) => {
      setResult(data)
      setValidation(null)
      setFiles({})
      toast.success('匯入完成')
      await queryClient.invalidateQueries({ queryKey: adminKeys.all })
      await queryClient.invalidateQueries({ queryKey: ['public'] })
    },
    onError: (e) => toast.error(toUserMessage(e), { duration: 10_000 }),
  })

  const exporter = useMutation({
    mutationFn: async (kind: 'families' | 'members' | 'relationships' | 'backup') => {
      const backup = await exportBackup()
      const stamp = timestamp()
      const { families, members, relationships } = backup.tables
      const familyName = new Map(families.map((f) => [f.id, f.name]))
      if (kind === 'backup') {
        download(
          `ndhu-math-family-backup-${stamp}.json`,
          JSON.stringify(backup, null, 2),
          'application/json',
        )
      } else if (kind === 'families') {
        download(
          `families-${stamp}.csv`,
          toCsv(families, ['id', 'name', 'description', 'is_active']),
        )
      } else if (kind === 'members') {
        download(
          `members-${stamp}.csv`,
          toCsv(
            members
              .filter((m) => !m.deleted_at)
              .map((m) => ({ ...m, family: familyName.get(m.family_id) ?? m.family_id, ref: '' })),
            ['id', 'ref', 'name', 'student_year', 'family', 'is_active'],
          ),
        )
      } else {
        download(
          `relationships-${stamp}.csv`,
          toCsv(
            relationships.map((r) => ({ senior: r.senior_id, junior: r.junior_id })),
            ['senior', 'junior'],
          ),
        )
      }
    },
    onError: (e) => toast.error(toUserMessage(e)),
  })

  async function readFile(key: FileKey, file: File | undefined) {
    if (!file) return
    const { rows, columns } = parseCsv(await file.text())
    const required = key === 'relationships' ? ['senior', 'junior'] : ['name']
    const missing = required.filter((c) => !columns.includes(c))
    if (missing.length > 0) {
      toast.error(`${file.name} 缺少欄位：${missing.join('、')}`)
      return
    }
    setFiles((prev) => ({ ...prev, [key]: { name: file.name, rows } }))
    setValidation(null)
    setResult(null)
  }

  const hasFiles = Object.values(files).some((f) => f.rows.length > 0)

  return (
    <div className="grid gap-6">
      <PageHeader
        title="匯入匯出與備份"
        description="CSV 匯入會先預覽與驗證，確認後以單一交易寫入；任何一列有誤就整批不寫入。"
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">CSV 匯入</CardTitle>
          <CardDescription>
            檔案請使用 UTF-8 編碼，第一列為欄位名稱。可只上傳其中一兩個檔案。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {(Object.keys(FILE_LABEL) as FileKey[]).map((key) => (
            <div key={key} className="grid gap-1.5 rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{FILE_LABEL[key]}</span>
                <Button asChild variant="outline" size="sm">
                  <label className="cursor-pointer">
                    <FileUp />
                    選擇檔案
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="sr-only"
                      aria-label={FILE_LABEL[key]}
                      onChange={(e) => {
                        void readFile(key, e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                  </label>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    download(`${key}-template.csv`, toCsv([], [...TEMPLATES[key].columns]))
                  }}
                >
                  下載範本
                </Button>
                {files[key] ? (
                  <span className="text-sm text-muted-foreground">
                    {files[key].name}：{files[key].rows.length} 列
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">欄位：{COLUMN_HELP[key]}</p>
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!hasFiles || preview.isPending}
              onClick={() => {
                preview.mutate()
              }}
            >
              {preview.isPending ? <Loader2 className="animate-spin" /> : null}
              預覽並驗證
            </Button>
            <Button
              disabled={!validation || validation.errors.length > 0 || submit.isPending}
              onClick={() => {
                submit.mutate()
              }}
            >
              {submit.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
              確認匯入
            </Button>
          </div>

          {validation ? (
            <div className="grid gap-3" aria-live="polite">
              <p className="text-sm">
                將處理：家族 {validation.summary.families} 筆、人員 {validation.summary.members}{' '}
                筆、直屬關係 {validation.summary.relationships} 筆。
              </p>
              {validation.errors.length > 0 ? (
                <Alert variant="destructive">
                  <AlertTriangle />
                  <AlertTitle>{validation.errors.length} 個錯誤，修正後才能匯入</AlertTitle>
                  <AlertDescription>
                    <ul className="max-h-64 list-disc overflow-auto pl-4">
                      {validation.errors.map((issue, i) => (
                        <li key={i}>
                          {issue.file} 第 {issue.row} 列：{issue.message}
                        </li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert>
                  <AlertTitle>驗證通過</AlertTitle>
                  <AlertDescription>可以按「確認匯入」寫入正式資料。</AlertDescription>
                </Alert>
              )}
              {validation.warnings.length > 0 ? (
                <Alert>
                  <AlertTitle>{validation.warnings.length} 個警告（不影響匯入）</AlertTitle>
                  <AlertDescription>
                    <ul className="max-h-64 list-disc overflow-auto pl-4">
                      {validation.warnings.map((issue, i) => (
                        <li key={i}>
                          {issue.file} 第 {issue.row} 列：{issue.message}
                        </li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              ) : null}
            </div>
          ) : null}

          {result ? (
            <Alert>
              <AlertTitle>匯入完成</AlertTitle>
              <AlertDescription>
                家族新增 {result.families_created}、更新 {result.families_updated}；人員新增{' '}
                {result.members_created}、更新 {result.members_updated}；直屬關係新增{' '}
                {result.relationships_created}、略過 {result.relationships_skipped}。
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">匯出與備份</CardTitle>
          <CardDescription>
            CSV 適合用 Excel
            檢視或修改後重新匯入；完整備份（JSON）包含所有資料表，含內部資料與操作紀錄，請妥善保存。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(
            [
              ['members', 'members.csv'],
              ['families', 'families.csv'],
              ['relationships', 'relationships.csv'],
              ['backup', '完整備份（JSON）'],
            ] as const
          ).map(([kind, label]) => (
            <Button
              key={kind}
              variant={kind === 'backup' ? 'default' : 'outline'}
              disabled={exporter.isPending}
              onClick={() => {
                exporter.mutate(kind)
              }}
            >
              <Download />
              {label}
            </Button>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
