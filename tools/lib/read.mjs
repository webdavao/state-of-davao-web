import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

// `report_subscribers` is physically ordered by arrival, which is response
// order, so the address list is a monotone subsequence of the responses even
// with no shared column and no timestamp. See backend/README.md.
export const FORBIDDEN_TABLES = ['report_subscribers']

// Submission time is a quasi-identifier on its own, and re-links the
// report-address list to the answers if that list ever leaks.
export const DROPPED_COLUMNS = ['created', 'updated']

/** Read-only, logging every statement so `forbiddenQueries` can assert on it. */
export function openSource(path) {
  const db = new DatabaseSync(path, { readOnly: true })
  const queries = []
  const source = {
    prepare(sql) {
      queries.push(sql)
      return db.prepare(sql)
    },
    close: () => db.close(),
    queries,
  }

  const tables = new Set(
    source
      .prepare("select name from sqlite_master where type = 'table'")
      .all()
      .map((row) => row.name),
  )
  for (const required of ['responses', 'answers']) {
    if (!tables.has(required)) {
      throw new Error(`${path} has no "${required}" table — is this a PocketBase pb_data/data.db?`)
    }
  }
  return source
}

/** Should be empty. */
export function forbiddenQueries(source) {
  return source.queries.filter((sql) =>
    FORBIDDEN_TABLES.some((table) => new RegExp(`\\b${table}\\b`).test(sql)),
  )
}

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** The instrument behind each `schema_hash`. Each snapshot verifies itself. */
function readSnapshots(db, edition) {
  const rows = db
    .prepare(
      'select edition, version, hash, schema from schema_snapshots where edition = ? order by rowid',
    )
    .all(edition)

  return rows.map((row) => {
    const verified = sha256(row.schema) === row.hash
    let parsed = null
    try {
      parsed = JSON.parse(row.schema)
    } catch {
      // Left null; the caller reports it as an unreadable revision.
    }
    return { edition: row.edition, version: row.version, hash: row.hash, verified, schema: parsed }
  })
}

/** Everything the export is allowed to see, already stripped of timestamps. */
export function readEdition(db, edition) {
  const hasSnapshots = db
    .prepare("select count(*) as n from sqlite_master where type='table' and name='schema_snapshots'")
    .get().n

  const responses = db
    .prepare(
      'select id, edition, schema_version, schema_hash, source from responses where edition = ? order by id',
    )
    .all(edition)

  const answers = new Map(responses.map((r) => [r.id, []]))
  const rows = db
    .prepare(
      'select response, question_key, row_key, value_key, value_text, value_number from answers where edition = ?',
    )
    .all(edition)
  for (const row of rows) {
    const bucket = answers.get(row.response)
    // Parent is in another edition, or gone.
    if (bucket) bucket.push(row)
  }

  return {
    edition,
    responses,
    answers,
    snapshots: hasSnapshots ? readSnapshots(db, edition) : [],
  }
}

/** Fisher-Yates over a copy. Source row order is arrival order. */
export function shuffled(items, random) {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Deterministic PRNG, so `--seed` reproduces a run exactly. */
export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
