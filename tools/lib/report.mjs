import { HIERARCHIES, SENSITIVE_COLUMN } from './disclosure.mjs'

const pct = (n, total) => (total ? `${((n / total) * 100).toFixed(1)}%` : '0%')

function checkTable(checks) {
  const verdict = (check) => (check.ok ? 'pass' : check.warn ? 'warn' : '**FAIL**')
  const rows = checks.map((check) => `| ${verdict(check)} | ${check.name} | ${check.detail} |`)
  return [
    '| | check | result |',
    '|---|---|---|',
    ...rows,
    '',
    'A **FAIL** stops publication. A `warn` is a judgement this tool cannot make',
    'for you: read those rows carefully rather than skimming for red.',
  ].join('\n')
}

function formatExclusions(excludedCount, excludedNote) {
  if (!excludedCount) return '0 (no test or invalid submissions excluded)'
  return excludedNote ? `${excludedCount} (${excludedNote})` : `${excludedCount}`
}

/**
 * Internal full audit report written alongside `internal/` and `review/`.
 * Not published directly — `public/disclosure.md` holds the public-safe summary.
 */
export function renderReport({
  edition,
  runAt,
  seed,
  k,
  excludedCount = 0,
  excludedNote = '',
  source,
  instrument,
  records,
  anonymised,
  risk,
  freeText,
  freeTextFlags,
  straightlining,
  checks,
  aggregates,
  cohorts = {},
}) {
  const total = records.length
  const unverified = source.snapshots.filter((s) => !s.verified)
  const unknownRevision = source.responses.filter(
    (r) => !r.schema_hash || !instrument.byHash.has(r.schema_hash),
  ).length

  const reasons = new Map()
  for (const flag of freeTextFlags) {
    for (const reason of flag.reasons) reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
  }

  const cohortKeys = Object.keys(cohorts)
  const cohortLines = cohortKeys.length
    ? cohortKeys.map((key) => {
        const info = cohorts[key]
        return `- \`${key}\`: cohort \`${info.cohort.slice(0, 12)}\` (added: ${info.addedOptions.join(', ')}; ${info.revisions.length} post-change revision(s))`
      })
    : ['- none detected: every question kept a stable option list across revisions']

  const levelLines = anonymised.quasiIdentifiers.map((column) => {
    const level = anonymised.levels[column]
    const depth = (HIERARCHIES[column] ?? []).length
    const state = level === 0 ? 'as collected' : level > depth ? 'suppressed' : `generalised (level ${level})`
    return `| \`${column}\` | ${state} |`
  })

  return `# Disclosure report (internal audit) — State of Davao Web ${edition}

Generated ${runAt} by \`tools/export.mjs\` (shuffle seed \`${seed}\`, threshold \`k = ${k}\`).

**Publication posture: aggregate-only.** Individual respondent rows are never
published publicly (\`public/responses.csv\` is never emitted), honoring the
${edition} consent promise: *"Results are published only in aggregate. No
individual response is ever shared."*

| directory | contents | may leave |
|---|---|---|
| \`public/\` | aggregate counts, codebook, export metadata, public disclosure summary | anywhere (CC BY 4.0) |
| \`internal/\` | every answer undamaged, open text linked to its record | the server, not the team |
| \`review/\` | open text, detached and flagged | only after a human reads it |

\`aggregates.csv\` holds ${aggregates.rows} rows across collected, coarse, and
cohort slices, ${aggregates.suppressedCells} of which were suppressed under
\`k = ${k}\` with zero-vs-suppressed masking and complementary suppression.
${aggregates.coarseQuestions.length ? `Coarse rollups were emitted for: ${aggregates.coarseQuestions.map((q) => `\`${q}\``).join(', ')}.` : 'No coarse rollup fallbacks were needed.'}

\`internal/\` is where organizer cross-tabs and editorial review are done. It
carries no timestamp, no arrival order and no address, so it can exist on a
core organizer's machine during drafting; it is never committed or published
and should be deleted once the release bundle is verified.

## What went in

| | |
|---|---|
| verified responses | ${source.responses.length} |
| excluded test submissions | ${formatExclusions(excludedCount, excludedNote)} |
| answer rows | ${[...source.answers.values()].reduce((n, rows) => n + rows.length, 0)} |
| revisions of the instrument | ${source.snapshots.length} |
| responses on an unknown revision | ${unknownRevision} |
| columns | ${instrument.columns.length} |
| open-text answers held back | ${freeText.length} |

${
  unverified.length
    ? `**${unverified.length} schema snapshot(s) failed self-verification.** The stored JSON no longer hashes to the hash it is filed under, so option labels decoded from it cannot be trusted: ${unverified.map((s) => `\`${s.hash.slice(0, 12)}\``).join(', ')}.`
    : 'Every schema snapshot re-hashes to its own stored hash, so option labels decode against the instrument each respondent actually saw.'
}

## What was removed on the way out

- **\`report_subscribers\` was never read.** It is physically ordered by arrival,
  which is response order, so the address list is a monotone subsequence of the
  responses even without a shared column or a timestamp.
- **\`created\` and \`updated\` are dropped everywhere.** Submission time is a
  quasi-identifier by itself, and it re-links addresses to answers if the
  address list ever leaks.
- **Row order is randomised and ids are surrogate.** No output preserves the
  order responses arrived in.
- **No record-level table is published.** \`public/\` contains aggregate counts
  and metadata only.
- **Open text is never published verbatim.** \`review/freetext.csv\` carries the
  answers with no link to the record they came from, to each other, or to any
  demographic column. \`internal/freetext.csv\` keeps that link, which is why it
  stops at the team.
- **Multi-select answers are sorted.** Tick order tracks the shuffled order the
  respondent was shown, which is a per-session fingerprint.

## Mid-field cohorts

${cohortLines.join('\n')}

## Internal record-level risk assessment (informational)

Even though no record-level table is published, this assessment documents why
the internal table cannot be shared outside the team (evaluated at
**k = ${anonymised.k}** over ${anonymised.quasiIdentifiers.length} quasi-identifiers:
${anonymised.quasiIdentifiers.map((c) => `\`${c}\``).join(', ')}):

| column | simulated final state |
|---|---|
${levelLines.join('\n')}

- equivalence classes: **${risk.classes}**
- smallest class: **${risk.smallestClass}**
- classes still below k: **${risk.classesBelowK}**
- unique records across all columns: **${risk.uniqueRecords} of ${total} (${pct(risk.uniqueRecords, total)})**
- homogeneous classes on \`${SENSITIVE_COLUMN}\`: **${risk.homogeneousClasses}** (${risk.homogeneousRows} records)
- locally suppressed outliers: **${anonymised.locallySuppressed}** (${pct(anonymised.locallySuppressed, total)})

## Open-text review note

${freeTextFlags.length} of ${freeText.length} open-text answers matched a pattern
that often means self-identification${
    reasons.size ? ` (${[...reasons].map(([reason, n]) => `${reason}: ${n}`).join(', ')})` : ''
  }. Detachment does not make a sentence like "the only backend dev at a Davao
agritech startup" safe. **Read every open-text answer before synthesizing themes
or quoting anything**, flagged or not.

## Data quality notes

- **Matrix straightlining: ${straightlining.straightlined} of ${straightlining.checked} complete grids** gave the
  same column on every row. Counted rather than dropped; the call is the
  analyst's.
- **${unknownRevision} response(s) predate schema snapshots**, so their columns read
  \`UNKNOWN_REVISION\` rather than being decoded against a revision they may not
  have been asked from.
- \`NOT_ASKED\` means the question did not exist in that respondent's revision.
  It is not a skip, and averaging over it as though it were would understate
  every question added mid-edition.

## Checks

${checkTable(checks)}

## What this does not do

- It does not implement differential privacy.
- It cannot tell whether an open-text answer identifies its author. It flags
  four patterns and defers to a human.
- Even aggregate marginals do not remove opt-in selection bias; the report
  caveat must disclose recruitment channels clearly.
`
}

/**
 * Public-safe disclosure summary written to `public/disclosure.md` and copied
 * into immutable release bundles. Contains zero raw responses, zero internal
 * record-level outlier details, and zero verbatim open text.
 */
export function renderPublicDisclosure({
  edition,
  runAt,
  seed,
  k,
  excludedCount = 0,
  excludedNote = '',
  source,
  instrument,
  straightlining,
  aggregates,
  cohorts = {},
}) {
  const unverified = source.snapshots.filter((s) => !s.verified)
  const unknownRevision = source.responses.filter(
    (r) => !r.schema_hash || !instrument.byHash.has(r.schema_hash),
  ).length
  const cohortKeys = Object.keys(cohorts)
  const cohortSection = cohortKeys.length
    ? cohortKeys
        .map((key) => {
          const info = cohorts[key]
          return `- **\`${key}\`**: option list expanded mid-field (added: ${info.addedOptions.map((o) => `\`${o}\``).join(', ')}). Post-change cohort counts are published under \`cohort = ${info.cohort.slice(0, 12)}…\` (full hash in \`codebook.json\`), withheld cleanly if cohort \`asked < ${k}\`.`
        })
        .join('\n')
    : '- Every question kept a stable option list across all instrument revisions.'

  return `# Disclosure summary — State of Davao Web ${edition}

Generated ${runAt} by \`tools/export.mjs\` (reproducibility seed \`${seed}\`).

## Aggregate-only guarantee

In accordance with the ${edition} consent promise — *"Results are published only
in aggregate. No individual response is ever shared."* — this release is
**strictly aggregate-only**:

- No individual respondent table (\`responses.csv\`) is published.
- No verbatim open-text responses or write-in answers are published. Open text
  is reviewed internally for aggregate theme synthesis only.
- \`report_subscribers\` is never read by the exporter.
- Submission timestamps, IP addresses, user agents, and arrival order are
  excluded or never collected.

## Sample summary

| metric | value |
|---|---|
| verified responses | ${source.responses.length} |
| excluded test submissions | ${formatExclusions(excludedCount, excludedNote)} |
| schema revisions | ${source.snapshots.length} (${unverified.length === 0 ? 'all self-verified' : `${unverified.length} failed verification`}) |
| responses on unknown revision | ${unknownRevision} |
| aggregate rows emitted | ${aggregates.rows} |
| suppressed cells (\`k = ${k}\`) | ${aggregates.suppressedCells} |
| coarse rollup fallbacks | ${aggregates.coarseQuestions.length ? aggregates.coarseQuestions.map((q) => `\`${q}\``).join(', ') : 'none'} |

## Small-cell protection (\`k = ${k}\`)

1. **Threshold floor**: Every published count is at least **${k}**. Suppressed
   cells leave \`count\` empty (\`""\`) and set \`suppressed = true\` so the
   column stays strictly numeric for downstream analysis.
2. **Zero-vs-suppressed masking**: All known schema option keys (plus
   \`(skipped)\` when present) are evaluated. Counts of \`0\` are masked the same
   way as counts between \`1\` and \`${k - 1}\` so row presence never reveals
   which options had zero respondents versus a small count.
3. **Complementary suppression**: For mutually exclusive questions
   (\`single_choice\`, \`scale\`, \`boolean\`, \`matrix\`), if \`asked < ${k}\`
   every row is suppressed. Otherwise, when a single row is suppressed or the
   hidden total is between \`1\` and \`${k - 1}\`, the smallest remaining visible
   row is iteratively suppressed until suppressed counts cannot be reconstructed
   by subtracting from \`asked\`.
4. **Coarse rollups (\`level = coarse\`)**: When a groupable question has zero
   publishable non-skipped cells at the collected granularity, a pre-defined
   coarse rollup is emitted using the exact same \`k = ${k}\` and complementary
   suppression rules (if at least one non-skipped coarse cell clears \`${k}\`).

## Mid-field cohort handling

${cohortSection}

## Data quality notes

- Matrix straightlining: ${straightlining.straightlined} of ${straightlining.checked}
  complete grids selected the same column on every row. Counted rather than
  removed.
- Non-probability sample: respondents chose to participate, so results reflect
  the Davao tech community reached during fieldwork rather than a random census.

## Limitations

- This release does not use differential privacy.
- One-way aggregates cannot produce arbitrary cross-tabs without risking
  small-cell re-identification.

## License

Published aggregate datasets and reports are licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with attribution to
State of Davao Web / webDavao.
`
}
