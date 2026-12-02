/**
 * Pure TypeScript CSV / TSV / JSON dataset profiler.
 *
 * Parses tabular scientific datasets deterministically and computes row/column
 * counts, inferred types, missing counts, numeric summary statistics
 * (min/max/mean/median/sd/quartiles), categorical levels, and candidate
 * plotting roles (group / x / y) so the agent never guesses schema.
 *
 * @module @louisultra/dsh-scifig/core
 */
import { extname } from 'node:path'
import { SciFigError } from './error.ts'

export type DatasetFormat = 'csv' | 'tsv' | 'json'
export type ColumnType = 'integer' | 'numeric' | 'categorical' | 'boolean' | 'datetime' | 'empty' | 'mixed'

export interface NumericStats {
  readonly min: number
  readonly max: number
  readonly mean: number
  readonly median: number
  readonly sd: number
  readonly q25: number
  readonly q75: number
}

export interface CategoricalLevel {
  readonly value: string
  readonly count: number
}

export interface GroupSummaryEntry {
  readonly group: string
  readonly count: number
  readonly mean: number
  readonly sd: number
}

export interface GroupSummary {
  readonly groupColumn: string
  readonly valueColumn: string
  readonly entries: readonly GroupSummaryEntry[]
}

export interface ColumnProfile {
  readonly name: string
  readonly type: ColumnType
  readonly nonNullCount: number
  readonly missingCount: number
  readonly uniqueCount: number
  readonly numeric?: NumericStats
  readonly levels?: readonly CategoricalLevel[]
  readonly samples: readonly string[]
}

export interface DatasetProfile {
  readonly format: DatasetFormat
  readonly rowCount: number
  readonly columnCount: number
  readonly totalMissingCells: number
  readonly columns: readonly ColumnProfile[]
  readonly candidateGroups: readonly string[]
  readonly candidateX: readonly string[]
  readonly candidateY: readonly string[]
  readonly recommendedCharts: readonly string[]
  readonly groupSummary?: GroupSummary
  readonly previewRows: readonly Record<string, string>[]
}

export interface ProfileOptions {
  readonly format?: DatasetFormat
  readonly filePath?: string
  readonly previewLimit?: number
  readonly maxLevels?: number
}

const MISSING_TOKENS = new Set(['', 'na', 'n/a', 'nan', 'null', 'none', 'undefined', '-', '--'])
const BOOL_TOKENS = new Set(['true', 'false', 'yes', 'no'])
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function isMissingValue(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (typeof value === 'number') return !Number.isFinite(value)
  if (typeof value === 'string') return MISSING_TOKENS.has(value.trim().toLowerCase())
  return false
}

function parseFiniteNumber(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return undefined
  // Allow standard scientific notation (e.g. -1.23e-4) and plain decimals; reject hex/whitespace tricks.
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) return undefined
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : undefined
}

/**
 * RFC 4180 delimited parser (supports quoted fields, embedded delimiters,
 * escaped `""`, embedded newlines, CRLF and LF).
 */
export function parseDelimitedText(input: string, delimiter: ',' | '\t'): string[][] {
  const text = stripBom(input)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true
      continue
    }
    if (ch === delimiter) {
      row.push(field)
      field = ''
      continue
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      field = ''
      if (row.some(cell => cell.trim().length > 0)) rows.push(row)
      row = []
      continue
    }
    field += ch
  }

  if (inQuotes) {
    throw new SciFigError('unterminated quoted field in delimited dataset', 'SCIFIG_DATASET_INVALID')
  }

  row.push(field)
  if (row.some(cell => cell.trim().length > 0)) rows.push(row)
  return rows
}

function detectFormat(text: string, options: ProfileOptions): DatasetFormat {
  if (options.format !== undefined) return options.format
  if (options.filePath !== undefined) {
    const ext = extname(options.filePath).toLowerCase()
    if (ext === '.tsv' || ext === '.tab') return 'tsv'
    if (ext === '.json') return 'json'
    if (ext === '.csv') return 'csv'
  }
  const trimmed = stripBom(text).trimStart()
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return 'json'
  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? ''
  const tabs = (firstLine.match(/\t/g) ?? []).length
  const commas = (firstLine.match(/,/g) ?? []).length
  if (tabs > 0 && tabs >= commas) return 'tsv'
  return 'csv'
}

function normalizeColumnNames(rawNames: readonly string[]): string[] {
  const seen = new Map<string, number>()
  return rawNames.map((raw, index) => {
    const base = raw.trim().length > 0 ? raw.trim() : `col_${index + 1}`
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count === 0 ? base : `${base}_${count + 1}`
  })
}

function parseJsonRows(text: string): { headers: string[]; records: Record<string, string>[] } {
  let parsed: unknown
  try {
    parsed = JSON.parse(stripBom(text))
  } catch (error) {
    throw new SciFigError(
      `invalid JSON dataset: ${error instanceof Error ? error.message : String(error)}`,
      'SCIFIG_DATASET_INVALID',
      { cause: error },
    )
  }

  let items: unknown[] | undefined
  if (Array.isArray(parsed)) {
    items = parsed
  } else if (typeof parsed === 'object' && parsed !== null) {
    const obj = parsed as Record<string, unknown>
    if (Array.isArray(obj.data)) {
      items = obj.data
    } else if (Array.isArray(obj.rows)) {
      items = obj.rows
    } else {
      // Columnar object: { colA: [...], colB: [...] }
      const entries = Object.entries(obj)
      if (entries.length > 0 && entries.every(([, val]) => Array.isArray(val))) {
        const headers = normalizeColumnNames(entries.map(([key]) => key))
        const maxLen = Math.max(...entries.map(([, val]) => (val as unknown[]).length), 0)
        const records: Record<string, string>[] = []
        for (let rowIdx = 0; rowIdx < maxLen; rowIdx += 1) {
          const rec: Record<string, string> = {}
          for (let colIdx = 0; colIdx < headers.length; colIdx += 1) {
            const colArr = entries[colIdx]![1] as unknown[]
            const cell = colArr[rowIdx]
            rec[headers[colIdx]!] = cell === null || cell === undefined ? '' : String(cell)
          }
          records.push(rec)
        }
        return { headers, records }
      }
    }
  }

  if (items === undefined || items.length === 0) {
    throw new SciFigError('JSON dataset must be a non-empty array of objects or columnar arrays', 'SCIFIG_DATASET_INVALID')
  }

  const headerSet = new Set<string>()
  const records: Record<string, string>[] = []
  for (const item of items) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new SciFigError('JSON dataset array elements must be plain objects', 'SCIFIG_DATASET_INVALID')
    }
    const rec: Record<string, string> = {}
    for (const [key, value] of Object.entries(item as Record<string, unknown>)) {
      headerSet.add(key)
      rec[key] = value === null || value === undefined
        ? ''
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)
    }
    records.push(rec)
  }

  const headers = [...headerSet]
  for (const rec of records) {
    for (const header of headers) {
      if (!(header in rec)) rec[header] = ''
    }
  }
  return { headers, records }
}

function roundStat(value: number): number {
  return Number.isFinite(value) ? Number(value.toPrecision(8)) : value
}

function quantile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0
  if (sorted.length === 1) return sorted[0]!
  const pos = (sorted.length - 1) * p
  const lower = Math.floor(pos)
  const upper = Math.ceil(pos)
  const weight = pos - lower
  return sorted[lower]! * (1 - weight) + sorted[upper]! * weight
}

function computeNumericStats(values: readonly number[]): NumericStats {
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  const sum = sorted.reduce((acc, v) => acc + v, 0)
  const mean = sum / n
  const variance = n > 1
    ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1)
    : 0
  return {
    min: roundStat(sorted[0]!),
    max: roundStat(sorted[n - 1]!),
    mean: roundStat(mean),
    median: roundStat(quantile(sorted, 0.5)),
    sd: roundStat(Math.sqrt(variance)),
    q25: roundStat(quantile(sorted, 0.25)),
    q75: roundStat(quantile(sorted, 0.75)),
  }
}

function inferColumnProfile(name: string, values: readonly string[], maxLevels: number): ColumnProfile {
  const nonNull: string[] = []
  let missingCount = 0
  const counts = new Map<string, number>()

  for (const raw of values) {
    if (isMissingValue(raw)) {
      missingCount += 1
      continue
    }
    const trimmed = raw.trim()
    nonNull.push(trimmed)
    counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1)
  }

  const uniqueCount = counts.size
  const samples = [...counts.keys()].slice(0, 5)

  if (nonNull.length === 0) {
    return { name, type: 'empty', nonNullCount: 0, missingCount, uniqueCount: 0, samples: [] }
  }

  const numericValues: number[] = []
  let allIntegers = true
  let boolCount = 0
  let dateCount = 0

  for (const val of nonNull) {
    const parsedNum = parseFiniteNumber(val)
    if (parsedNum !== undefined) {
      numericValues.push(parsedNum)
      if (!Number.isInteger(parsedNum)) allIntegers = false
    }
    if (BOOL_TOKENS.has(val.toLowerCase())) boolCount += 1
    if (ISO_DATE_RE.test(val)) dateCount += 1
  }

  let type: ColumnType
  if (numericValues.length === nonNull.length) {
    type = allIntegers ? 'integer' : 'numeric'
  } else if (boolCount === nonNull.length) {
    type = 'boolean'
  } else if (dateCount === nonNull.length) {
    type = 'datetime'
  } else if (numericValues.length > 0 && numericValues.length >= nonNull.length * 0.5) {
    type = 'mixed'
  } else {
    type = 'categorical'
  }

  const numeric = type === 'numeric' || type === 'integer'
    ? computeNumericStats(numericValues)
    : undefined

  const shouldIncludeLevels = type === 'categorical' || type === 'boolean' || (type === 'integer' && uniqueCount <= 12)
  const levels = shouldIncludeLevels
    ? [...counts.entries()]
        .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
        .slice(0, maxLevels)
        .map(([value, count]) => ({ value, count }))
    : undefined

  return {
    name,
    type,
    nonNullCount: nonNull.length,
    missingCount,
    uniqueCount,
    ...(numeric !== undefined ? { numeric } : {}),
    ...(levels !== undefined ? { levels } : {}),
    samples,
  }
}

function isIdentifierLike(col: ColumnProfile, rowCount: number): boolean {
  const lower = col.name.toLowerCase()
  if (/^(id|sample_?id|subject_?id|replicate|rep|index|row_?id)$/.test(lower)) return true
  if (col.type === 'integer' && col.uniqueCount === rowCount && rowCount >= 8) {
    // Check if monotonically sequential 0..N-1 or 1..N
    if (col.numeric !== undefined && col.numeric.max - col.numeric.min === rowCount - 1) return true
  }
  return false
}

function isTimeOrDoseLike(name: string): boolean {
  return /(time|day|hour|min|sec|week|month|year|epoch|step|iter|dose|conc|temp|wavelength|freq|age|x$|_x$)/i.test(name)
}

/**
 * Profile CSV, TSV, or JSON tabular content in pure TypeScript.
 */
export function profileDatasetContent(content: string, options: ProfileOptions = {}): DatasetProfile {
  const previewLimit = Math.max(0, Math.min(options.previewLimit ?? 15, 100))
  const maxLevels = Math.max(1, Math.min(options.maxLevels ?? 20, 100))
  const format = detectFormat(content, options)

  let headers: string[]
  let records: Record<string, string>[]

  if (format === 'json') {
    const parsed = parseJsonRows(content)
    headers = parsed.headers
    records = parsed.records
  } else {
    const matrix = parseDelimitedText(content, format === 'tsv' ? '\t' : ',')
    if (matrix.length === 0) {
      throw new SciFigError('dataset file is empty', 'SCIFIG_DATASET_INVALID')
    }
    const headerRow = matrix[0]!
    if (headerRow.length === 0) {
      throw new SciFigError('dataset header row is empty', 'SCIFIG_DATASET_INVALID')
    }
    headers = normalizeColumnNames(headerRow)
    records = []
    for (let i = 1; i < matrix.length; i += 1) {
      const cells = matrix[i]!
      const rec: Record<string, string> = {}
      for (let col = 0; col < headers.length; col += 1) {
        rec[headers[col]!] = cells[col] ?? ''
      }
      records.push(rec)
    }
  }

  if (headers.length === 0) {
    throw new SciFigError('dataset contains no columns', 'SCIFIG_DATASET_INVALID')
  }

  const rowCount = records.length
  const columns: ColumnProfile[] = headers.map((name) =>
    inferColumnProfile(name, records.map(rec => rec[name] ?? ''), maxLevels),
  )

  const totalMissingCells = columns.reduce((sum, col) => sum + col.missingCount, 0)

  const candidateGroups: string[] = []
  const candidateX: string[] = []
  const candidateY: string[] = []

  for (const col of columns) {
    if (col.type === 'empty') continue
    if (isIdentifierLike(col, rowCount)) continue

    if (col.type === 'categorical' || col.type === 'boolean') {
      if (col.uniqueCount >= 2 && col.uniqueCount <= Math.max(12, Math.floor(rowCount * 0.6))) {
        candidateGroups.push(col.name)
        candidateX.push(col.name)
      }
      continue
    }

    if (col.type === 'datetime') {
      candidateX.push(col.name)
      continue
    }

    if (col.type === 'numeric' || col.type === 'integer') {
      if (isTimeOrDoseLike(col.name)) {
        candidateX.push(col.name)
      } else {
        candidateY.push(col.name)
        // A numeric column with few distinct levels can also act as an x-axis factor.
        if (col.uniqueCount >= 2 && col.uniqueCount <= 10) {
          candidateX.push(col.name)
        }
      }
    }
  }

  // Fallback: if all numeric columns were tagged as time/dose or none as x, keep useful suggestions.
  if (candidateX.length === 0) {
    for (const col of columns) {
      if ((col.type === 'numeric' || col.type === 'integer') && !isIdentifierLike(col, rowCount)) {
        candidateX.push(col.name)
        break
      }
    }
  }
  if (candidateY.length === 0) {
    for (const col of columns) {
      if ((col.type === 'numeric' || col.type === 'integer') && !isIdentifierLike(col, rowCount) && !candidateX.includes(col.name)) {
        candidateY.push(col.name)
      }
    }
  }

  const recommendedCharts: string[] = []
  const hasGroup = candidateGroups.length > 0
  const hasTime = columns.some(col => col.type === 'datetime' || isTimeOrDoseLike(col.name))
  const numericYCount = candidateY.length

  if (hasGroup && numericYCount > 0) {
    if (rowCount <= 60) {
      recommendedCharts.push('strip/jitter raw-points + mean±SD (small-n honest comparison)')
    } else {
      recommendedCharts.push('violin/box + raw-point overlay with mean±CI')
    }
  }
  if (hasTime && numericYCount > 0) {
    recommendedCharts.push('line plot with shaded SD/95% CI ribbon across time/dose')
  }
  if (numericYCount >= 2) {
    recommendedCharts.push('scatter plot with linear/LOESS fit and correlation annotation')
  }
  if (recommendedCharts.length === 0 && numericYCount >= 1) {
    recommendedCharts.push('histogram / ECDF / kernel density distribution')
  }

  // Exact full-dataset group means across all rows (never truncated to previewRows).
  let groupSummary: GroupSummary | undefined
  const groupColName = candidateGroups[0]
  const valueColName = candidateY[0] ?? columns.find(c => c.type === 'numeric' || c.type === 'integer')?.name
  if (groupColName !== undefined && valueColName !== undefined) {
    const buckets = new Map<string, number[]>()
    for (const rec of records) {
      const rawGroup = rec[groupColName] ?? ''
      const rawVal = rec[valueColName] ?? ''
      if (isMissingValue(rawGroup) || isMissingValue(rawVal)) continue
      const num = parseFiniteNumber(rawVal)
      if (num === undefined) continue
      const gKey = rawGroup.trim()
      const arr = buckets.get(gKey)
      if (arr !== undefined) arr.push(num)
      else buckets.set(gKey, [num])
    }
    if (buckets.size >= 2) {
      const entries: GroupSummaryEntry[] = [...buckets.entries()]
        .slice(0, 12)
        .map(([group, vals]) => {
          const stats = computeNumericStats(vals)
          return {
            group,
            count: vals.length,
            mean: stats.mean,
            sd: stats.sd,
          }
        })
      groupSummary = {
        groupColumn: groupColName,
        valueColumn: valueColName,
        entries,
      }
    }
  }

  return {
    format,
    rowCount,
    columnCount: columns.length,
    totalMissingCells,
    columns,
    candidateGroups,
    candidateX,
    candidateY,
    recommendedCharts,
    ...(groupSummary !== undefined ? { groupSummary } : {}),
    previewRows: records.slice(0, previewLimit),
  }
}
