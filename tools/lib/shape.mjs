// Flattens the stored one-row-per-answer form into one record per respondent,
// decoding each against the revision that respondent saw rather than against
// the current schema file.

/** The question was not in this respondent's revision. Not a skip. */
export const NOT_ASKED = 'NOT_ASKED'
/** The response predates schema snapshots, so its revision is unknown. */
export const UNKNOWN_REVISION = 'UNKNOWN_REVISION'
/** An open-text answer exists. The text itself is not in this table. */
export const TEXT_PROVIDED = 'provided'
/** Removed to satisfy k-anonymity. */
export const SUPPRESSED = 'SUPPRESSED'

const FREE_TEXT_TYPES = new Set(['text', 'long_text', 'email'])

const questionsOf = (schema) =>
  (schema?.sections ?? []).flatMap((section) => section.questions ?? [])

function indexRevision(schema) {
  const index = new Map()
  for (const question of questionsOf(schema)) index.set(question.key, question)
  return index
}

/**
 * One index per `schema_hash`, plus the column list. Column order comes from
 * the revision with the most responses behind it; anything only present in
 * another revision is appended rather than dropped.
 */
export function buildInstrument({ snapshots, responses }) {
  const byHash = new Map()
  for (const snapshot of snapshots) {
    if (snapshot.schema) byHash.set(snapshot.hash, indexRevision(snapshot.schema))
  }

  const counts = new Map()
  for (const response of responses) {
    counts.set(response.schema_hash, (counts.get(response.schema_hash) ?? 0) + 1)
  }
  const ranked = [...byHash.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))

  const columns = []
  const seen = new Set()
  for (const hash of ranked) {
    for (const [key, question] of byHash.get(hash)) {
      if (question.role === 'report_email') continue // never stored on a response
      for (const column of columnsFor(key, question)) {
        if (seen.has(column.name)) continue
        seen.add(column.name)
        columns.push(column)
      }
    }
  }
  return { byHash, columns }
}

/** A matrix becomes one column per row; everything else is one column. */
function columnsFor(key, question) {
  if (question.type !== 'matrix') {
    return [{ name: key, question: key, type: question.type, row: null }]
  }
  return (question.rows ?? []).map((row) => ({
    name: `${key}.${row.key}`,
    question: key,
    type: 'matrix',
    row: row.key,
  }))
}

/**
 * Every option label the edition ever used, merged across revisions so an
 * option retired mid-edition still decodes.
 */
export function buildCodebook(snapshots) {
  const book = {}
  for (const snapshot of snapshots) {
    if (!snapshot.schema) continue
    for (const question of questionsOf(snapshot.schema)) {
      if (question.role === 'report_email') continue
      const entry = (book[question.key] ??= {
        type: question.type,
        title: question.title,
        options: {},
        rows: {},
        columns: {},
        revisions: [],
      })
      if (!entry.revisions.includes(snapshot.hash)) entry.revisions.push(snapshot.hash)
      for (const option of question.options ?? []) entry.options[option.key] = option.label
      for (const row of question.rows ?? []) entry.rows[row.key] = row.label
      for (const column of question.columns ?? []) entry.columns[column.key] = column.label
      if (question.scale) entry.scale = question.scale
      if (question.allowOther) entry.options.other = question.otherLabel ?? 'Other (write-in)'
    }
  }
  for (const entry of Object.values(book)) {
    for (const empty of ['options', 'rows', 'columns']) {
      if (Object.keys(entry[empty]).length === 0) delete entry[empty]
    }
  }
  return book
}

/**
 * Detects questions whose option list expanded across schema snapshots (for
 * example a multi-choice checklist where a later revision added options).
 *
 * Returns a map keyed by question key with:
 *   cohort           — latest snapshot hash carrying the expanded option list
 *   revisions        — all post-change snapshot hashes (same expanded options)
 *   earlierRevisions — snapshot hashes prior to the expansion
 *   addedOptions     — option keys introduced by the expansion
 *   note             — human-readable explanation
 */
export function detectCohorts(snapshots) {
  const history = new Map()
  for (const snapshot of snapshots) {
    if (!snapshot.schema) continue
    for (const question of questionsOf(snapshot.schema)) {
      if (question.role === 'report_email') continue
      if (!question.options || question.options.length === 0) continue
      const keys = new Set(question.options.map((opt) => opt.key))
      if (question.allowOther) keys.add('other')
      const list = history.get(question.key) ?? []
      list.push({ hash: snapshot.hash, version: snapshot.version, keys })
      history.set(question.key, list)
    }
  }

  const cohorts = {}
  for (const [questionKey, entries] of history) {
    if (entries.length < 2) continue

    // Find the last point where new option keys appeared relative to earlier
    // revisions. Any revision from that point onward shares the expanded list.
    const seenKeys = new Set(entries[0].keys)
    let changeIndex = -1
    let addedAtChange = []

    for (let i = 1; i < entries.length; i++) {
      const added = [...entries[i].keys].filter((key) => !seenKeys.has(key))
      if (added.length > 0) {
        changeIndex = i
        addedAtChange = added
      }
      for (const key of entries[i].keys) seenKeys.add(key)
    }

    if (changeIndex === -1) continue

    const earlierRevisions = [...new Set(entries.slice(0, changeIndex).map((e) => e.hash))]
    const postRevisions = [...new Set(entries.slice(changeIndex).map((e) => e.hash))]
    const latestHash = postRevisions[postRevisions.length - 1]

    cohorts[questionKey] = {
      cohort: latestHash,
      revisions: postRevisions,
      earlierRevisions,
      addedOptions: addedAtChange.sort(),
      note: `Option list expanded mid-field (added: ${addedAtChange.sort().join(', ')}); cohort rows cover post-change revision(s) only.`,
    }
  }
  return cohorts
}

/**
 * One flat record per respondent, plus their open text held separately. Free
 * text never travels in the record; write-ins count as free text.
 */
export function shapeResponses(source, instrument) {
  const records = []
  const freeText = []

  for (const response of source.responses) {
    const revision = instrument.byHash.get(response.schema_hash)
    const known = response.schema_hash && revision
    const rows = source.answers.get(response.id) ?? []

    const byQuestion = new Map()
    for (const row of rows) {
      if (!byQuestion.has(row.question_key)) byQuestion.set(row.question_key, [])
      byQuestion.get(row.question_key).push(row)
    }

    const record = { _source_id: response.id, schema_hash: response.schema_hash || '' }

    for (const column of instrument.columns) {
      if (!known) {
        record[column.name] = UNKNOWN_REVISION
        continue
      }
      const question = revision.get(column.question)
      if (!question) {
        record[column.name] = NOT_ASKED
        continue
      }
      record[column.name] = cellFor(column, question, byQuestion.get(column.question) ?? [])
    }

    for (const row of rows) {
      const question = revision?.get(row.question_key)
      const text = (row.value_text ?? '').trim()
      if (!text) continue
      const isWriteIn = row.value_key === 'other'
      if (!isWriteIn && !FREE_TEXT_TYPES.has(question?.type ?? '')) continue
      // Keeps its record id; the published copy strips it, which is what
      // detaching means.
      freeText.push({
        id: response.id,
        question_key: isWriteIn ? `${row.question_key}__other` : row.question_key,
        text,
      })
    }

    records.push(record)
  }

  return { records, freeText }
}

function cellFor(column, question, rows) {
  if (rows.length === 0) return ''

  switch (question.type) {
    case 'matrix': {
      const match = rows.find((row) => row.row_key === column.row)
      return match?.value_key ?? ''
    }
    case 'scale': {
      const value = rows[0].value_number
      return value === null || value === undefined ? '' : String(value)
    }
    case 'multi_choice': {
      // Sorted: tick order tracks the per-respondent shuffled order they saw.
      const keys = rows.map((row) => row.value_key).filter(Boolean).sort()
      return keys.join(';')
    }
    case 'text':
    case 'long_text':
    case 'email':
      return rows.some((row) => (row.value_text ?? '').trim()) ? TEXT_PROVIDED : ''
    default:
      return rows[0].value_key ?? ''
  }
}
