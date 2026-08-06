#!/usr/bin/env node
import { parseArgs } from 'node:util'

import { AGGREGATE_COLUMNS, frequencies, suppressedCells } from './lib/aggregate.mjs'
import {
  anonymise,
  DEFAULT_QUASI_IDENTIFIERS,
  findEmails,
  findStraightlining,
  residualRisk,
  scanFreeText,
} from './lib/disclosure.mjs'
import { auditColumns, ensureDir, outPath, writeCsv, writeJson, writeText } from './lib/emit.mjs'
import { forbiddenQueries, mulberry32, openSource, readEdition, shuffled } from './lib/read.mjs'
import { renderReport } from './lib/report.mjs'
import { buildCodebook, buildInstrument, shapeResponses } from './lib/shape.mjs'

/**
 * Builds an analysable extract of one edition, and refuses to build an unsafe
 * one.
 *
 * Three tiers, because three different rules apply:
 *
 *   internal/   every answer, undamaged, open text linked to its record. The
 *               report is written from here — `public/` holds one-way counts
 *               and suppressed cells, and cannot produce a single cross-tab.
 *               Safe to take off the server, not safe to publish.
 *   review/     open text, detached. Needs a human before any of it is quoted.
 *   public/     what ships with the report.
 *
 * All three are CSV. An internal *database* was the obvious shape and the
 * wrong one: in the stored one-row-per-answer form it pivots straight back to
 * a wide record, so it could not be made publishable, and in wide form it was
 * the CSV beside it with extra steps.
 *
 * The live database is opened read-only and `report_subscribers` is never
 * queried — asserted against the statement log, not merely intended. See
 * backend/README.md for why that collection cannot be exported at all.
 */

const USAGE = `Usage: node tools/export.mjs [options]

  --db <path>          PocketBase data.db      (default backend/pb_data/data.db)
  --edition <code>     which edition           (default 2026)
  --out <dir>          output directory        (default export/<edition>)
  --k <n>              k-anonymity target      (default 5)
  --qi <a,b,c>         quasi-identifier columns to enforce k over
  --drop <a,b,c>       leave these columns out of the record-level table only;
                       they stay in the aggregates and the internal extract
  --seed <n>           fix the row shuffle, for a reproducible run
  --allow-unsafe       exit 0 despite failures. Files still land where their
                       checks put them; this silences the gate, nothing more
`

function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      db: { type: 'string', default: 'backend/pb_data/data.db' },
      edition: { type: 'string', default: '2026' },
      out: { type: 'string' },
      k: { type: 'string', default: '5' },
      qi: { type: 'string' },
      drop: { type: 'string' },
      seed: { type: 'string' },
      'allow-unsafe': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  })

  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }

  const edition = values.edition
  const outDir = ensureDir(values.out ?? `export/${edition}`)
  const publicDir = ensureDir(outPath(outDir, 'public'))
  const k = Number(values.k)
  const quasiIdentifiers = values.qi ? values.qi.split(',').map((s) => s.trim()) : DEFAULT_QUASI_IDENTIFIERS
  const seed = values.seed ? Number(values.seed) : Math.floor(Math.random() * 0x100000000)

  const db = openSource(values.db)
  let source
  try {
    source = readEdition(db, edition)
  } finally {
    db.close()
  }

  if (source.responses.length === 0) {
    process.stderr.write(`No responses for edition ${edition} in ${values.db}.\n`)
    return 1
  }

  const random = mulberry32(seed)

  // Shuffled first, then re-identified: surrogate ids are assigned in the new
  // order, so neither the order nor the id carries arrival position.
  const order = shuffled(source.responses, random)
  const renamed = order.map((response, index) => ({
    ...response,
    id: `r${String(index + 1).padStart(5, '0')}`,
    _originalId: response.id,
  }))
  const answers = new Map(
    renamed.map((response) => [response.id, source.answers.get(response._originalId) ?? []]),
  )
  const shuffledSource = { ...source, responses: renamed, answers }

  const instrument = buildInstrument(shuffledSource)
  const codebook = buildCodebook(source.snapshots)
  const { records, freeText } = shapeResponses(shuffledSource, instrument)

  // Dropped from the record-level table only. A thirteen-way multi-select is
  // near-unique per respondent and k-anonymity over the declared identifiers
  // never sees it; the counts it supports are safe, the row it sits on is not.
  const dropped = new Set(values.drop ? values.drop.split(',').map((s) => s.trim()) : [])
  const published = records.map((record) => {
    const out = {}
    for (const [column, value] of Object.entries(record)) {
      if (column === '_source_id') continue
      if (dropped.has(column) || dropped.has(column.split('.')[0])) continue
      out[column] = value
    }
    return out
  })
  const anonymised = anonymise(published, { k, quasiIdentifiers })
  const risk = residualRisk(anonymised.records, { quasiIdentifiers: anonymised.quasiIdentifiers, k })

  // Detached and independently shuffled: a respondent's three open answers
  // read together are as identifying as a name, so they do not stay together.
  const linkedText = freeText
  const detachedText = shuffled(
    freeText.map(({ id: _id, ...rest }) => rest),
    random,
  )
  const freeTextFlags = scanFreeText(detachedText)
  const straightlining = findStraightlining(anonymised.records, instrument.columns)

  // Marginals are safe where a record-level table is not, so they are computed
  // from the full detail and published whatever happens to the wide table.
  const aggregates = frequencies(records, instrument.columns, { k })
  writeCsv(outPath(publicDir, 'aggregates.csv'), AGGREGATE_COLUMNS, aggregates)

  // The undamaged copy, in the same columns as the published one so the two
  // can be diffed to see exactly what anonymising cost. Every cross-tab in the
  // report comes from here; `public/` holds one-way counts and cannot produce
  // one. It carries no timestamp, no arrival order and no address, which is
  // what makes it safe to have on a laptop rather than only on the server.
  const internalDir = ensureDir(outPath(outDir, 'internal'))
  const internalColumns = ['id', 'schema_hash', ...instrument.columns.map((c) => c.name)]
  writeCsv(
    outPath(internalDir, 'responses.csv'),
    internalColumns,
    records.map(({ _source_id: id, ...rest }) => ({ id, ...rest })),
  )
  // Linked, unlike the review copy: attributing a quote needs the role and
  // experience of whoever wrote it, and that is precisely why it is internal.
  writeCsv(
    outPath(internalDir, 'freetext.csv'),
    ['id', 'question_key', 'text'],
    linkedText,
  )
  writeText(outPath(internalDir, 'README.md'), internalReadme(edition))

  // Open text always needs a human before any of it is published, so it never
  // lands in the directory named for things that are ready to publish.
  const reviewDir = ensureDir(outPath(outDir, 'review'))
  writeCsv(outPath(reviewDir, 'freetext.csv'), ['question_key', 'text'], detachedText, {
    bom: true,
  })
  writeJson(outPath(reviewDir, 'freetext-flags.json'), freeTextFlags)

  writeJson(outPath(publicDir, 'codebook.json'), {
    edition,
    generated: new Date().toISOString().slice(0, 10),
    notes: {
      NOT_ASKED: 'the question did not exist in this response’s revision of the instrument',
      UNKNOWN_REVISION: 'the response predates schema snapshots; its revision is not recorded',
      SUPPRESSED: 'removed to satisfy k-anonymity',
      provided: 'an open-text answer exists; the text is in freetext.csv, unlinked',
      '': 'skipped',
      multi_choice: 'semicolon-separated option keys, sorted',
      matrix: 'one column per row, named question.row',
    },
    // Enough to build a dtype map without parsing the questions. `sentinels`
    // is what actually occurs in this file, not what could: a `scale` column
    // is the only numeric one, and it only reads as a number if nothing put a
    // word in it. Computed rather than declared, because "could in principle"
    // would mark every column and tell a reader nothing.
    columns: describeColumns(instrument.columns, anonymised.records),
    questions: codebook,
  })
  writeText(outPath(publicDir, 'README.md'), publicReadme(edition, k))

  // Two kinds of finding, and conflating them is what makes a safety tool get
  // switched off. A blocking check is something the tool can be sure about and
  // can fix by holding a file back. A warning is a judgement the tool cannot
  // make: it always has something to say, so gating on it would train whoever
  // runs this to reach for --allow-unsafe every time and stop reading.
  const emailHits = findEmails(anonymised.records)
  const textEmailHits = findEmails(detachedText)
  // The handle is closed; the statement log it kept is not.
  const read = forbiddenQueries(db)
  const bannedColumns = auditColumns([
    { name: 'internal/responses.csv', columns: internalColumns },
    { name: 'public/aggregates.csv', columns: AGGREGATE_COLUMNS },
    { name: 'review/freetext.csv', columns: ['question_key', 'text'] },
    { name: 'internal/freetext.csv', columns: ['id', 'question_key', 'text'] },
  ])
  const checks = [
    {
      name: 'report_subscribers never queried',
      ok: read.length === 0,
      detail: read.length ? `${read.length} statement(s) touched it` : 'no statement mentions it',
    },
    {
      name: 'no timestamp or address column in any output',
      ok: bannedColumns.length === 0,
      detail: bannedColumns.length ? bannedColumns.join(', ') : 'none',
    },
    {
      name: 'no email address in the record-level table',
      ok: emailHits.length === 0,
      detail: emailHits.length ? `${emailHits.length} match(es)` : 'none',
      recordLevel: true,
    },
    {
      name: `every equivalence class has at least k=${k} members`,
      // `classes > 0` matters: once every record has been stripped there are no
      // classes left to be below k, and the check would otherwise pass vacuously
      // on the emptiest possible table.
      ok: risk.classesBelowK === 0 && risk.classes > 0,
      detail: risk.classes
        ? `${risk.classes} classes, ${risk.classesBelowK} below k, smallest ${risk.smallestClass}`
        : 'no classes left: every record was stripped',
      recordLevel: true,
    },
    {
      // Without this, a sample too sparse to anonymise passes every other check
      // by having had every quasi-identifier blanked, and the empty table looks
      // like a clean bill of health.
      name: 'local suppression stayed within budget',
      ok: anonymised.locallySuppressed <= anonymised.budget,
      detail: `${anonymised.locallySuppressed} of ${anonymised.records.length} records stripped, budget ${anonymised.budget}`,
      recordLevel: true,
    },
    {
      name: 'every schema snapshot re-hashes to its own hash',
      ok: source.snapshots.every((snapshot) => snapshot.verified),
      detail: `${source.snapshots.filter((s) => s.verified).length}/${source.snapshots.length} verified`,
    },
    {
      // Not a gate. Over twenty-odd categorical columns almost every respondent
      // is unique, on real data as much as here, so gating would mean the tool
      // never passes. It is the number to look at before deciding how much of
      // the record-level table to publish, and it belongs in the report.
      name: 'records unique across every column (warning)',
      ok: risk.uniqueRecords === 0,
      detail: `${risk.uniqueRecords} of ${anonymised.records.length} — an intruder who knows a target's full answer set can find them`,
      warn: true,
    },
    {
      name: 'open text needs reading before release (warning)',
      ok: freeTextFlags.length === 0 && textEmailHits.length === 0,
      detail: `${freeTextFlags.length} of ${detachedText.length} flagged${textEmailHits.length ? `, including ${textEmailHits.length} email address(es)` : ''}`,
      warn: true,
    },
  ]

  // Where the wide table lands is the finding, not a footnote about it. A
  // record-level table that failed its checks must not sit in the directory
  // whose name says it is ready to go out.
  const recordsSafe = checks.every((check) => check.ok || !check.recordLevel || check.warn)
  const recordsDir = recordsSafe ? publicDir : ensureDir(outPath(outDir, 'unsafe'))
  const columns = ['schema_hash', ...instrument.columns.map((column) => column.name)].filter(
    (column) => !dropped.has(column) && !dropped.has(column.split('.')[0]),
  )
  writeCsv(outPath(recordsDir, 'responses.csv'), columns, anonymised.records)
  if (!recordsSafe) {
    writeText(
      outPath(recordsDir, 'README.md'),
      `# Not publishable\n\nThis table failed the record-level disclosure checks in\n\`../disclosure-report.md\`. Publishing it would put a nameable person's salary\nband into the open.\n\nUse \`../public/aggregates.csv\` instead, which is safe at any sample size, or\nre-run with a narrower \`--qi\` set, a higher \`--k\`, or fewer columns.\n`,
    )
  }

  writeText(
    outPath(outDir, 'disclosure-report.md'),
    renderReport({
      edition,
      runAt: new Date().toISOString().slice(0, 10),
      seed,
      source,
      instrument,
      records: anonymised.records,
      anonymised,
      risk,
      freeText: detachedText,
      freeTextFlags,
      straightlining,
      checks,
      recordsSafe,
      aggregates: { rows: aggregates.length, suppressedCells: suppressedCells(aggregates) },
    }),
  )

  const failed = checks.filter((check) => !check.ok && !check.warn)
  const warned = checks.filter((check) => !check.ok && check.warn)
  const label = (check) => (check.ok ? 'ok  ' : check.warn ? 'warn' : 'FAIL')

  process.stdout.write(
    [
      `${source.responses.length} responses, ${instrument.columns.length} columns, ${detachedText.length} open-text answers`,
      '',
      `  publish:  ${publicDir}/`,
      `  internal: ${internalDir}/ — full detail, off the server but not published`,
      `  review:   ${reviewDir}/ — open text, read before quoting any of it`,
      recordsSafe ? '' : `  UNSAFE:   ${recordsDir}/responses.csv — failed its checks, do not publish`,
      `  report:   ${outPath(outDir, 'disclosure-report.md')}`,
      '',
      ...checks.map((check) => `  ${label(check)} ${check.name} — ${check.detail}`),
      '',
    ]
      .filter((line) => line !== '')
      .join('\n')
      .concat('\n'),
  )

  if (failed.length === 0) {
    if (warned.length) {
      process.stderr.write(
        `\n${warned.length} warning(s). Nothing was held back; the judgement is yours.\nRead the residual-risk section of disclosure-report.md before publishing.\n`,
      )
    }
    return 0
  }

  if (values['allow-unsafe']) {
    process.stderr.write(
      `\n${failed.length} check(s) failed. --allow-unsafe was given, so nothing was held back.\nRead disclosure-report.md before publishing any of it.\n`,
    )
    return 0
  }

  process.stderr.write(
    [
      '',
      `${failed.length} check(s) failed.`,
      recordsSafe
        ? 'Nothing was routed to unsafe/, but the failures above need answering.'
        : `The record-level table is not publishable and was written to ${recordsDir}/ instead of public/.`,
      '',
      'public/aggregates.csv is safe at any sample size and is what most of the',
      'report needs. For a publishable record-level table, narrow --qi, raise --k,',
      'or drop columns with --drop.',
      '',
    ].join('\n'),
  )
  return 1
}

const SENTINELS = ['NOT_ASKED', 'UNKNOWN_REVISION', 'SUPPRESSED', 'provided']

function describeColumns(columns, records) {
  return columns.map((column) => {
    const seen = SENTINELS.filter((token) =>
      records.some((record) => record[column.name] === token),
    )
    return {
      name: column.name,
      question: column.question,
      row: column.row,
      type: column.type,
      sentinels: seen,
      numeric: column.type === 'scale' && seen.length === 0,
    }
  })
}

function internalReadme(edition) {
  return `# State of Davao Web ${edition} — internal extract

**Do not publish any of this.** The bundle in \`../public/\` is what goes out.

| file | what it is |
|---|---|
| \`responses.csv\` | one row per respondent, undamaged: nothing suppressed, nothing generalised |
| \`freetext.csv\` | open text, linked to the record it came from |

This is where the report is written from, because \`../public/\` cannot do the
job on its own: \`aggregates.csv\` holds one-way counts and so cannot produce a
single cross-tab, its small cells are suppressed, and its open text is detached
from any context that would let a quote be attributed.

It is safe to have somewhere other than the server, which the live database is
not. It carries no submission times, no arrival order, no ids that mean
anything outside this file, and no report-mailing-list addresses — the live
\`pb_data/data.db\` holds all four, which is why that file never moves.

It is not safe to hand to anyone outside the team, and it is not safe to
publish. Its columns identify people in combination, which is the entire
subject of \`../disclosure-report.md\`.

Same columns as \`../public/responses.csv\`, so diffing the two shows exactly
what anonymising cost.
`
}

function publicReadme(edition, k) {
  return `# State of Davao Web ${edition} — open dataset

Anonymised responses to the State of Davao Web ${edition} survey. Free for
anyone to read, quote and re-analyse.

| file | what it is |
|---|---|
| \`aggregates.csv\` | how many people gave each answer, per question |
| \`responses.csv\` | one row per respondent, one column per question — present only when it passed the disclosure checks |
| \`codebook.json\` | what every key means, per revision of the questionnaire |

\`aggregates.csv\` has one row per question and answer, with \`asked\` as the
denominator: the number of respondents who saw that question at all. Where a
count is below the small-cell threshold — "two people chose this" is a short
enough list to be a name — \`count\` is **empty** and \`suppressed\` is \`true\`.
Empty rather than a word so the column stays a number: arithmetic then skips
those cells instead of silently turning your total into text.

Open-text answers are not included. They are the one part of a survey like this
that cannot be anonymised by rule, only by reading, and they are released
separately if at all.

## Loading it

Everything is RFC 4180 UTF-8 with \`\\n\` line endings, so the defaults work:

\`\`\`python
import pandas as pd
agg  = pd.read_csv("aggregates.csv")     # count is float64, NA where suppressed
resp = pd.read_csv("responses.csv")      # blank cells become NaN

agg.groupby("question")["count"].sum()   # skips suppressed cells
\`\`\`

\`\`\`sql
-- duckdb, no import step
select value, count from read_csv('aggregates.csv') where question = 'languages';
\`\`\`

Two things to know before you trust a number:

**A multi-select is one cell, semicolon-separated and sorted.** Split it before
counting, or use the aggregates, which already have.

\`\`\`python
resp["languages"].str.get_dummies(";").sum().sort_values(ascending=False)
\`\`\`

**\`NOT_ASKED\` is not a skip, and it is a word in an otherwise ordinary column.**
It marks a question that did not exist in the version of the questionnaire that
respondent saw. Counting it as a skip understates every question added partway
through; counting it in a denominator is worse. \`codebook.json\` lists, per
column, which of these words actually occur in this file and which columns are
therefore clean numbers:

\`\`\`python
import json
cols = json.load(open("codebook.json"))["columns"]
numeric = [c["name"] for c in cols if c["numeric"]]
\`\`\`

## Reading it

- A blank cell is a skipped question. Almost every question was optional, and a
  blank is a real answer.
- \`NOT_ASKED\` means the question did not exist yet in the version of the
  questionnaire that respondent saw. It is not a skip: leaving it in a
  denominator understates every question added partway through.
- Multi-select answers are semicolon-separated option keys, sorted.
- A matrix is one column per row, named \`question.row\`.
- \`provided\` means the respondent wrote something; the text is in
  \`freetext.csv\` with no way back to this row, on purpose.
- \`SUPPRESSED\` means the value was removed because the combination it belonged
  to was rare enough to identify someone.

## What was done to it

Responses are anonymous at collection: no IP address, no user agent, no
account, and the report mailing list is stored in a separate table with no
timestamp that is never exported.

For this release, on top of that: submission times removed, row order
randomised, ids replaced, open text detached, and demographic combinations
generalised or suppressed until no combination describes fewer than ${k}
people. The full account, including what those measures do *not* cover, is in
the disclosure report published with the survey report.

## What it cannot tell you

Respondents chose to take part, so this is not a random sample of developers in
Davao. \`heard_about\` records how each respondent found the survey and is the
only handle on that bias. Weight or caveat accordingly.
`
}

process.exitCode = main(process.argv.slice(2))
