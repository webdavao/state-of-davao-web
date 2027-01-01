import { HIERARCHIES } from './disclosure.mjs'
import { NOT_ASKED, SUPPRESSED, UNKNOWN_REVISION } from './shape.mjs'

// One-way frequency tables with hardened small-cell suppression, zero-vs-
// suppressed masking, complementary suppression, coarse rollups, and mid-field
// cohort awareness.
//
// A suppressed count is an empty cell plus a `true` in `suppressed`, never a
// word in the number column: pandas would type the column as text and `.sum()`
// would concatenate rather than raise.

// Not an answer, so not a category.
const STRUCTURAL = new Set([NOT_ASKED, UNKNOWN_REVISION, SUPPRESSED])

export const SKIPPED = '(skipped)'

const MUTUALLY_EXCLUSIVE = new Set(['single_choice', 'scale', 'boolean', 'matrix'])

export const AGGREGATE_COLUMNS = [
  'question',
  'row',
  'value',
  'count',
  'suppressed',
  'asked',
  'not_asked',
  'cohort',
  'level',
]

// Coarse rollups aligned with disclosure.mjs HIERARCHIES plus sensible salary
// bands. Only questions listed here get a `level: 'coarse'` fallback when their
// collected level yields zero publishable non-skipped cells.
export const COARSE_MAPS = {
  monthly_salary_php: {
    under_20k: 'under_50k',
    '20k_35k': 'under_50k',
    '35k_50k': 'under_50k',
    '50k_80k': '50k_120k',
    '80k_120k': '50k_120k',
    '120k_160k': '120k_plus',
    '160k_250k': '120k_plus',
    '250k_plus': '120k_plus',
    not_earning: 'not_earning',
    prefer_not_to_say: 'prefer_not_to_say',
  },
  age_range: { ...HIERARCHIES.age_range[0] },
  experience_years: { ...HIERARCHIES.experience_years[0] },
  company_size: { ...HIERARCHIES.company_size[0] },
  industry: { ...HIERARCHIES.industry[0] },
  employer_location: { ...HIERARCHIES.employer_location[0] },
  location: { ...HIERARCHIES.location[0] },
}

export const COARSE_LABELS = {
  under_50k: 'Under ₱50,000',
  '50k_120k': '₱50,000 – ₱120,000',
  '120k_plus': '₱120,000+',
  not_earning: 'Not currently earning',
  prefer_not_to_say: 'Prefer not to say',
  under_25: 'Under 25',
  '45_plus': '45+',
  under_3: 'Under 3 years',
  '3_10': '3–10 years',
  under_50: '1–50 people',
  '51_1000': '51–1,000 people',
  software: 'IT, software & BPO',
  commerce: 'Commerce, finance, logistics & agriculture',
  services: 'Marketing & media',
  public_sector: 'Education, government, healthcare & nonprofit',
  abroad: 'Outside the Philippines',
  davao_area: 'Davao City & Davao Region',
}

function knownValuesFor(column, codebook) {
  const entry = codebook?.[column.question]
  if (!entry) return []

  if (column.type === 'matrix') {
    return Object.keys(entry.columns ?? {})
  }
  if (column.type === 'scale') {
    const min = entry.scale?.min
    const max = entry.scale?.max
    if (Number.isInteger(min) && Number.isInteger(max) && max >= min) {
      const values = []
      for (let v = min; v <= max; v++) values.push(String(v))
      return values
    }
    return Object.keys(entry.options ?? {})
  }
  if (column.type === 'boolean') {
    const keys = Object.keys(entry.options ?? {})
    return keys.length ? keys : ['true', 'false']
  }
  if (column.type === 'single_choice' || column.type === 'multi_choice') {
    return Object.keys(entry.options ?? {})
  }
  return []
}

function mapCoarseValue(value, coarseMap) {
  if (!coarseMap || value === SKIPPED) return value
  return coarseMap[value] ?? value
}

/**
 * Computes frequency rows for one column with zero-vs-suppressed masking and
 * complementary suppression for mutually exclusive questions.
 */
function aggregateColumn(
  records,
  column,
  { k = 5, codebook = null, cohort = '', level = 'collected', coarseMap = null } = {},
) {
  const counts = new Map()
  for (const key of knownValuesFor(column, codebook)) {
    const mapped = coarseMap ? mapCoarseValue(key, coarseMap) : key
    counts.set(mapped, 0)
  }

  let asked = 0
  let notAsked = 0

  for (const record of records) {
    const raw = record[column.name]
    if (STRUCTURAL.has(raw)) {
      notAsked += 1
      continue
    }
    asked += 1

    const values =
      column.type === 'multi_choice'
        ? String(raw ?? '')
            .split(';')
            .filter(Boolean)
        : [raw === '' || raw === undefined ? SKIPPED : String(raw)]

    if (values.length === 0) values.push(SKIPPED)
    for (const value of values) {
      const mapped = coarseMap ? mapCoarseValue(value, coarseMap) : value
      counts.set(mapped, (counts.get(mapped) ?? 0) + 1)
    }
  }

  const cells = [...counts.entries()].map(([value, count]) => ({
    value,
    trueCount: count,
    suppressed: asked < k || count < k,
  }))

  // Complementary suppression applies to mutually exclusive questions when
  // `asked >= k`. When `asked < k`, all rows are already suppressed above.
  if (asked >= k && MUTUALLY_EXCLUSIVE.has(column.type)) {
    const sumVisible = () =>
      cells.filter((cell) => !cell.suppressed).reduce((sum, cell) => sum + cell.trueCount, 0)
    const suppressedCount = () => cells.filter((cell) => cell.suppressed).length

    while (true) {
      const visible = cells.filter((cell) => !cell.suppressed)
      if (visible.length === 0) break

      const sCount = suppressedCount()
      if (sCount === 0) break

      const hiddenTotal = asked - sumVisible()
      const needsMore = sCount === 1 || (hiddenTotal > 0 && hiddenTotal < k)
      if (!needsMore) break

      // Suppress the smallest remaining visible cell (ties broken by value key
      // for deterministic output).
      visible.sort((a, b) => a.trueCount - b.trueCount || a.value.localeCompare(b.value))
      visible[0].suppressed = true
    }
  }

  // Sort visible rows by count descending then value key; sort suppressed rows
  // strictly by value key so row position never leaks 0 vs small count.
  const visibleRows = cells
    .filter((cell) => !cell.suppressed)
    .sort((a, b) => b.trueCount - a.trueCount || a.value.localeCompare(b.value))
  const suppressedRows = cells
    .filter((cell) => cell.suppressed)
    .sort((a, b) => a.value.localeCompare(b.value))

  return [...visibleRows, ...suppressedRows].map((cell) => ({
    question: column.question,
    row: column.row ?? '',
    value: cell.value,
    count: cell.suppressed ? '' : cell.trueCount,
    suppressed: cell.suppressed ? 'true' : 'false',
    asked,
    not_asked: notAsked,
    cohort,
    level,
  }))
}

function hasPublishableNonSkipped(rows) {
  return rows.some((row) => row.suppressed === 'false' && row.value !== SKIPPED)
}

/**
 * Generates aggregate rows for all columns.
 *
 * Options:
 *   k        — minimum publishable cell count (default 5)
 *   codebook — decoded question codebook (enables zero-vs-suppressed masking)
 *   cohorts  — map of mid-field expanded questions from detectCohorts()
 */
export function frequencies(
  records,
  columns,
  { k = 5, codebook = null, cohorts = null } = {},
) {
  const out = []

  for (const column of columns) {
    const collectedRows = aggregateColumn(records, column, {
      k,
      codebook,
      cohort: '',
      level: 'collected',
    })
    out.push(...collectedRows)

    // Coarse rollup fallback when collected level has zero publishable
    // non-skipped cells.
    const coarseMap = COARSE_MAPS[column.question]
    if (coarseMap && !hasPublishableNonSkipped(collectedRows)) {
      const coarseRows = aggregateColumn(records, column, {
        k,
        codebook,
        cohort: '',
        level: 'coarse',
        coarseMap,
      })
      if (hasPublishableNonSkipped(coarseRows)) {
        out.push(...coarseRows)
      }
    }

    // Mid-field cohort rows restricted to post-change revisions when a
    // question's option list expanded across schema snapshots.
    const cohortInfo = cohorts?.[column.question]
    if (cohortInfo) {
      const allowed = new Set(cohortInfo.revisions)
      const cohortRecords = records.filter((record) => allowed.has(record.schema_hash))
      const cohortRows = aggregateColumn(cohortRecords, column, {
        k,
        codebook,
        cohort: cohortInfo.cohort,
        level: 'collected',
      })
      out.push(...cohortRows)
    }
  }

  return out
}

export function suppressedCells(rows) {
  return rows.filter((row) => row.suppressed === 'true').length
}

/**
 * Verifies aggregate CSV invariants: count is empty or non-negative integer,
 * suppressed matches count emptiness, and no non-skipped count is below k.
 */
export function auditAggregates(rows, { k = 5 } = {}) {
  const issues = []
  for (const [index, row] of rows.entries()) {
    const countText = row.count === null || row.count === undefined ? '' : String(row.count)
    if (countText !== '' && !/^\d+$/.test(countText)) {
      issues.push(`row ${index + 1} (${row.question}/${row.value}): non-numeric count "${countText}"`)
      continue
    }
    if (row.suppressed === 'true' && countText !== '') {
      issues.push(`row ${index + 1} (${row.question}/${row.value}): suppressed row has count "${countText}"`)
    }
    if (row.suppressed === 'false' && countText === '') {
      issues.push(`row ${index + 1} (${row.question}/${row.value}): unsuppressed row has empty count`)
    }
    if (row.suppressed === 'false' && Number(countText) < k) {
      issues.push(`row ${index + 1} (${row.question}/${row.value}): unsuppressed count ${countText} < k=${k}`)
    }
  }
  return issues
}
