import { NOT_ASKED, SUPPRESSED, UNKNOWN_REVISION } from './shape.mjs'

/**
 * One-way frequency tables with small-cell suppression.
 *
 * The safe output, and for most of the report the only one needed. A count of
 * how many people chose Tailwind discloses nothing about any of them; it is
 * the *combination* of eight answers on one row that identifies, which is why
 * a record-level table needs k-anonymity and a marginal does not.
 *
 * Computed from the full shaped records rather than from the anonymised ones:
 * generalising `industry` to protect one outlier would otherwise degrade the
 * industry counts for everybody, for no gain a marginal can benefit from.
 *
 * The one thing a marginal does leak is a rare category — if two people picked
 * an option, naming those two is a short list. So any non-zero count below `k`
 * is suppressed. Zero stays zero: nobody is disclosed by an option nobody took.
 *
 * A suppressed count is an empty cell and a `true` in `suppressed`, never a
 * word in the number column. Writing "SUPPRESSED" there costs a reader more
 * than it tells them: pandas types the column as text and `.sum()` silently
 * concatenates every value into a string instead of raising, so the mistake
 * surfaces as a plausible wrong number rather than an error. Empty reads as
 * NA in every tool, arithmetic skips it, and the flag says why.
 */

/** Not an answer: no respondent chose it, so it is not a category. */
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

      // A multi-select with nothing ticked is a skip, not an absence of rows.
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

/** How many cells the small-cell rule removed, for the disclosure report. */
export function suppressedCells(rows) {
  return rows.filter((row) => row.suppressed === 'true').length
}
