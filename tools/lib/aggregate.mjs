import { NOT_ASKED, SUPPRESSED, UNKNOWN_REVISION } from './shape.mjs'

// One-way frequency tables with small-cell suppression. Computed from the full
// shaped records rather than the anonymised ones, so generalising a column to
// protect one outlier does not degrade its counts for everybody.
//
// A suppressed count is an empty cell plus a `true` in `suppressed`, never a
// word in the number column: pandas would type the column as text and `.sum()`
// would concatenate rather than raise.

// Not an answer, so not a category.
const STRUCTURAL = new Set([NOT_ASKED, UNKNOWN_REVISION, SUPPRESSED])

const SKIPPED = '(skipped)'

export function frequencies(records, columns, { k = 5 } = {}) {
  const out = []

  for (const column of columns) {
    const counts = new Map()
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
      for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
    }

    for (const [value, count] of [...counts].sort((a, b) => b[1] - a[1])) {
      const suppressed = count > 0 && count < k && value !== SKIPPED
      out.push({
        question: column.question,
        row: column.row ?? '',
        value,
        count: suppressed ? '' : count,
        suppressed: suppressed ? 'true' : 'false',
        asked,
        not_asked: notAsked,
      })
    }
  }

  return out
}

export const AGGREGATE_COLUMNS = [
  'question',
  'row',
  'value',
  'count',
  'suppressed',
  'asked',
  'not_asked',
]

export function suppressedCells(rows) {
  return rows.filter((row) => row.suppressed === 'true').length
}
