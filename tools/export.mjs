#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { parseArgs } from 'node:util'

import {
  AGGREGATE_COLUMNS,
  auditAggregates,
  frequencies,
  suppressedCells,
} from './lib/aggregate.mjs'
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
import { renderPublicDisclosure, renderReport } from './lib/report.mjs'
import { buildCodebook, buildInstrument, detectCohorts, shapeResponses } from './lib/shape.mjs'

// Builds an aggregate-only public extract and private organizer working files
// for one edition, in three tiers:
//
//   public/     aggregate-only outputs that ship with the report (CC BY 4.0)
//   internal/   every answer undamaged, open text linked — never published
//   review/     open text, detached, for human theme synthesis — never published
//
// Individual respondent rows are NEVER published publicly, honoring the
// consent promise: "Results are published only in aggregate. No individual
// response is ever shared."
//
// The live database is opened read-only and `report_subscribers` is never
// queried, asserted against the statement log. See backend/README.md.

const USAGE = `Usage: node tools/export.mjs [options]

  --db <path>              PocketBase data.db   (default backend/pb_data/data.db)
  --edition <code>         which edition        (default 2026)
  --out <dir>              output directory     (default export/<edition>)
  --k <n>                  small-cell floor     (default 5)
  --qi <a,b,c>             quasi-identifier columns for internal risk audit
  --seed <n>               fix the row shuffle, for a reproducible run
  --excluded-count <n>     aggregate count of excluded test submissions (default 0)
  --excluded-note <text>   short note describing exclusions (default "")
  --allow-unsafe           exit 0 despite failing checks (public/ stays aggregate-only)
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
      seed: { type: 'string' },
      'excluded-count': { type: 'string', default: '0' },
      'excluded-note': { type: 'string', default: '' },
      'allow-unsafe': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  })

  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }

  const edition = values.edition
  const k = Number(values.k)
  if (!Number.isInteger(k) || k < 1) {
    process.stderr.write(`Invalid --k value "${values.k}": must be a positive integer.\n`)
    return 1
  }

  const excludedCount = Number(values['excluded-count'])
  if (!Number.isInteger(excludedCount) || excludedCount < 0) {
    process.stderr.write(
      `Invalid --excluded-count value "${values['excluded-count']}": must be a non-negative integer.\n`,
    )
    return 1
  }
  const excludedNote = values['excluded-note'].trim()

  const outDir = ensureDir(values.out ?? `export/${edition}`)
  const publicDir = ensureDir(outPath(outDir, 'public'))
  const quasiIdentifiers = values.qi
    ? values.qi.split(',').map((s) => s.trim())
    : DEFAULT_QUASI_IDENTIFIERS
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

  const runAt = new Date().toISOString().slice(0, 10)
  const random = mulberry32(seed)

  // Shuffled before ids are assigned, so neither order nor id carries arrival
  // position.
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
  const cohorts = detectCohorts(source.snapshots)
  const { records, freeText } = shapeResponses(shuffledSource, instrument)

  // Internal risk simulation only — no record-level table is ever written to public/.
  const internalOnly = records.map(({ _source_id: _id, ...rest }) => rest)
  const anonymised = anonymise(internalOnly, { k, quasiIdentifiers })
  const risk = residualRisk(anonymised.records, {
    quasiIdentifiers: anonymised.quasiIdentifiers,
    k,
  })

  // Independently shuffled, so one respondent's open answers do not stay together.
  const linkedText = freeText
  const detachedText = shuffled(
    freeText.map(({ id: _id, ...rest }) => rest),
    random,
  )
  const freeTextFlags = scanFreeText(detachedText)
  const straightlining = findStraightlining(records, instrument.columns)

  // Hardened aggregate-only frequencies with zero-vs-suppressed masking,
  // complementary suppression, coarse rollups, and mid-field cohort rows.
  const aggregates = frequencies(records, instrument.columns, { k, codebook, cohorts })
  const coarseQuestions = [
    ...new Set(aggregates.filter((row) => row.level === 'coarse').map((row) => row.question)),
  ]
  const aggregateSummary = {
    rows: aggregates.length,
    suppressedCells: suppressedCells(aggregates),
    coarseQuestions,
  }
  writeCsv(outPath(publicDir, 'aggregates.csv'), AGGREGATE_COLUMNS, aggregates)

  // Strictly non-public internal extract for organizer analysis & cross-tabs.
  const internalDir = ensureDir(outPath(outDir, 'internal'))
  const internalColumns = ['id', 'schema_hash', ...instrument.columns.map((c) => c.name)]
  writeCsv(
    outPath(internalDir, 'responses.csv'),
    internalColumns,
    records.map(({ _source_id: id, ...rest }) => ({ id, ...rest })),
  )
  writeCsv(
    outPath(internalDir, 'freetext.csv'),
    ['id', 'question_key', 'text'],
    linkedText,
  )
  writeText(outPath(internalDir, 'README.md'), internalReadme(edition))

  // Strictly non-public detached open text for human review & theme synthesis.
  const reviewDir = ensureDir(outPath(outDir, 'review'))
  writeCsv(outPath(reviewDir, 'freetext.csv'), ['question_key', 'text'], detachedText, {
    bom: true,
  })
  writeJson(outPath(reviewDir, 'freetext-flags.json'), freeTextFlags)

  const schemaHashes = source.snapshots.map((snapshot) => snapshot.hash)

  writeJson(outPath(publicDir, 'codebook.json'), {
    edition,
    generated: runAt,
    notes: {
      NOT_ASKED: 'the question did not exist in this response’s revision of the instrument',
      UNKNOWN_REVISION: 'the response predates schema snapshots; its revision is not recorded',
      provided: 'an open-text answer exists; verbatim text is never published',
      '(skipped)': 'no answer given by a respondent who saw the question',
      cohort: 'empty for pooled counts; set to the latest post-change schema hash for mid-field option expansions',
      level: 'collected as asked, or coarse fallback when collected cells are all suppressed',
    },
    columns: describeColumns(instrument.columns, records),
    questions: codebook,
    cohorts,
  })

  writeJson(outPath(publicDir, 'export-meta.json'), {
    edition,
    generated: runAt,
    k,
    seed,
    verifiedResponses: source.responses.length,
    excludedCount,
    excludedNote,
    schemaHashes,
    cohorts,
  })

  writeText(
    outPath(publicDir, 'disclosure.md'),
    renderPublicDisclosure({
      edition,
      runAt,
      seed,
      k,
      excludedCount,
      excludedNote,
      source,
      instrument,
      straightlining,
      aggregates: aggregateSummary,
      cohorts,
    }),
  )

  writeText(outPath(publicDir, 'README.md'), publicReadme(edition, k))

  // Audits & checks
  const aggregateEmailHits = findEmails(aggregates)
  const aggregateIssues = auditAggregates(aggregates, { k })
  const textEmailHits = findEmails(detachedText)
  const read = forbiddenQueries(db)
  const bannedColumns = auditColumns([
    { name: 'internal/responses.csv', columns: internalColumns },
    { name: 'public/aggregates.csv', columns: AGGREGATE_COLUMNS },
    { name: 'review/freetext.csv', columns: ['question_key', 'text'] },
    { name: 'internal/freetext.csv', columns: ['id', 'question_key', 'text'] },
  ])
  const leakedRecordFile = existsSync(outPath(publicDir, 'responses.csv'))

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
      name: 'no individual responses.csv emitted to public/',
      ok: !leakedRecordFile,
      detail: leakedRecordFile ? 'public/responses.csv exists!' : 'aggregate-only enforced',
    },
    {
      name: 'no email address in public/aggregates.csv',
      ok: aggregateEmailHits.length === 0,
      detail: aggregateEmailHits.length ? `${aggregateEmailHits.length} match(es)` : 'none',
    },
    {
      name: `aggregates satisfy k=${k} suppression and numeric-count invariants`,
      ok: aggregateIssues.length === 0,
      detail: aggregateIssues.length ? aggregateIssues.slice(0, 3).join('; ') : `${aggregates.length} rows verified`,
    },
    {
      name: 'every schema snapshot re-hashes to its own hash',
      ok: source.snapshots.every((snapshot) => snapshot.verified),
      detail: `${source.snapshots.filter((s) => s.verified).length}/${source.snapshots.length} verified`,
    },
    {
      name: 'internal records unique across every column (warning)',
      ok: risk.uniqueRecords === 0,
      detail: `${risk.uniqueRecords} of ${anonymised.records.length} — confirms why internal/responses.csv must never be published`,
      warn: true,
    },
    {
      name: 'open text needs reading before theme synthesis (warning)',
      ok: freeTextFlags.length === 0 && textEmailHits.length === 0,
      detail: `${freeTextFlags.length} of ${detachedText.length} flagged${textEmailHits.length ? `, including ${textEmailHits.length} email address(es)` : ''}`,
      warn: true,
    },
  ]

  writeText(
    outPath(outDir, 'disclosure-report.md'),
    renderReport({
      edition,
      runAt,
      seed,
      k,
      excludedCount,
      excludedNote,
      source,
      instrument,
      records: anonymised.records,
      anonymised,
      risk,
      freeText: detachedText,
      freeTextFlags,
      straightlining,
      checks,
      aggregates: aggregateSummary,
      cohorts,
    }),
  )

  const failed = checks.filter((check) => !check.ok && !check.warn)
  const warned = checks.filter((check) => !check.ok && check.warn)
  const label = (check) => (check.ok ? 'ok  ' : check.warn ? 'warn' : 'FAIL')

  process.stdout.write(
    [
      `${source.responses.length} verified responses, ${instrument.columns.length} columns, ${detachedText.length} open-text answers${excludedCount ? ` (${excludedCount} excluded)` : ''}`,
      '',
      `  public:   ${publicDir}/ — aggregate-only release files (CC BY 4.0)`,
      `  internal: ${internalDir}/ — full detail, organizer-only, never published`,
      `  review:   ${reviewDir}/ — detached open text, never published verbatim`,
      `  report:   ${outPath(outDir, 'disclosure-report.md')} (internal audit)`,
      '',
      ...checks.map((check) => `  ${label(check)} ${check.name} — ${check.detail}`),
      '',
    ]
      .join('\n')
      .concat('\n'),
  )

  if (failed.length === 0) {
    if (warned.length) {
      process.stderr.write(
        `\n${warned.length} warning(s). public/ is aggregate-only; review disclosure-report.md for internal handling notes.\n`,
      )
    }
    return 0
  }

  if (values['allow-unsafe']) {
    process.stderr.write(
      `\n${failed.length} check(s) failed. --allow-unsafe was given; do NOT publish without resolving them.\n`,
    )
    return 0
  }

  process.stderr.write(
    `\n${failed.length} check(s) failed. Review disclosure-report.md before packing a release.\n`,
  )
  return 1
}

const SENTINELS = ['NOT_ASKED', 'UNKNOWN_REVISION', 'provided']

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

**Do not publish or commit any of this.** Only the aggregate-only bundle in
\`../public/\` goes out.

| file | what it is |
|---|---|
| \`responses.csv\` | one row per respondent, undamaged: nothing suppressed, nothing generalised |
| \`freetext.csv\` | open text, linked to the record it came from |

This is used strictly by core organizers during analysis and cross-tab checks.
It carries no submission times, no arrival order, no ids that mean anything
outside this file, and no report-mailing-list addresses — the live
\`pb_data/data.db\` holds all four, which is why that file never moves off the
server.

It is **not** safe to hand to anyone outside the team, and it is **not** safe
to publish. Its columns identify people in combination. Delete local copies once
the versioned release bundle is verified and published.
`
}

function publicReadme(edition, k) {
  return `# State of Davao Web ${edition} — open aggregate dataset

Aggregate results from the State of Davao Web ${edition} survey, licensed under
**[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. Free to read,
quote, chart, and re-analyse with attribution to State of Davao Web / webDavao.

## Aggregate-only guarantee

In keeping with the ${edition} consent promise (*"Results are published only in
aggregate. No individual response is ever shared."*), this dataset contains
**zero record-level respondent rows** and **zero verbatim open-text answers**.
No \`responses.csv\` or \`freetext.csv\` is published.

| file | what it is |
|---|---|
| \`aggregates.csv\` | one-way counts per question/row/value, with \`k = ${k}\` complementary suppression |
| \`codebook.json\` | decoded question titles, option labels, revisions, and mid-field cohorts |
| \`export-meta.json\` | reproducibility metadata, schema hashes, and aggregate exclusion counts |
| \`disclosure.md\` | public-safe summary of privacy controls and data quality notes |
| \`README.md\` | this file |

## Loading \`aggregates.csv\`

RFC 4180 UTF-8 with \`\\n\` line endings (no BOM), so standard parsers work
with defaults:

\`\`\`python
import pandas as pd
agg = pd.read_csv("aggregates.csv")  # count is float64, NaN where suppressed

# Filter pooled collected rows only (avoids double-counting coarse or cohort slices)
pooled = agg[(agg["cohort"].fillna("") == "") & (agg["level"] == "collected")]
\`\`\`

\`\`\`sql
-- duckdb, no import step
select value, count, asked
from read_csv('aggregates.csv')
where question = 'languages'
  and coalesce(cohort, '') = ''
  and level = 'collected';
\`\`\`

### Columns

| column | description |
|---|---|
| \`question\` | question key from \`codebook.json\` |
| \`row\` | matrix row key (empty for non-matrix questions) |
| \`value\` | option key, scale value, or \`(skipped)\` |
| \`count\` | integer count (\`>= ${k}\`), or **empty** when suppressed |
| \`suppressed\` | \`true\` when withheld, \`false\` when published |
| \`asked\` | respondents who saw the question in this slice |
| \`not_asked\` | respondents whose schema revision did not include the question |
| \`cohort\` | empty for pooled counts; latest post-change schema hash for mid-field option expansions |
| \`level\` | \`collected\` (as asked) or \`coarse\` (grouped rollup fallback) |

## Disclosure controls

- **Small-cell floor (\`k = ${k}\`)**: Counts below ${k} are suppressed. \`count\`
  is left empty (\`""\`) rather than replaced with text so numeric columns stay
  numeric.
- **Zero-vs-suppressed masking**: Every known option key from the schema (plus
  \`(skipped)\` when present) is emitted. Zero counts are masked identically to
  small counts (\`1..${k - 1}\`) so row presence never leaks which options were
  empty. Suppressed rows are sorted alphabetically by key rather than true count.
- **Complementary suppression**: For mutually exclusive questions
  (\`single_choice\`, \`scale\`, \`boolean\`, \`matrix\`), when \`asked < ${k}\`
  all rows are suppressed. Otherwise, if a single row is suppressed or the
  hidden total is between \`1\` and \`${k - 1}\`, the smallest remaining visible
  row is iteratively suppressed so withheld counts cannot be reconstructed from
  \`asked\`.
- **Coarse rollups (\`level = coarse\`)**: When a groupable question has zero
  publishable non-skipped cells at \`collected\` granularity, a pre-defined
  coarse rollup is included under \`level = coarse\` using the same suppression
  rules.
- **Mid-field cohorts (\`cohort\`)**: When a question's option list expanded
  partway through fieldwork, cohort rows restricted to post-change revision(s)
  are emitted alongside pooled rows under \`cohort = <latestHash>\`.

## What it cannot tell you

Respondents opted in, so this is a non-probability sample of developers in
Davao rather than a random census. Treat proportions accordingly.

## License

Licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
Repository source code remains MIT.
`
}

process.exitCode = main(process.argv.slice(2))
