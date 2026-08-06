import { HIERARCHIES, SENSITIVE_COLUMN } from './disclosure.mjs'

/**
 * The disclosure report.
 *
 * Its job is to make the extract's limits legible to whoever publishes it. A
 * tool that silently coarsens and suppresses teaches the person running it
 * that the output is safe; one that prints what it could not fix teaches them
 * where to look. The "what this does not protect against" section is the
 * important half.
 */

const pct = (n, total) => (total ? `${((n / total) * 100).toFixed(1)}%` : '0%')

function checkTable(checks) {
  const verdict = (check) => (check.ok ? 'pass' : check.warn ? 'warn' : '**FAIL**')
  const rows = checks.map((check) => `| ${verdict(check)} | ${check.name} | ${check.detail} |`)
  return [
    '| | check | result |',
    '|---|---|---|',
    ...rows,
    '',
    'A **FAIL** holds a file back. A `warn` is a judgement this tool cannot make',
    'for you: it will have something to say on every run, which is why it does',
    'not gate anything. Read those two rows properly rather than skimming for red.',
  ].join('\n')
}

export function renderReport({
  edition,
  runAt,
  seed,
  source,
  instrument,
  records,
  anonymised,
  risk,
  freeText,
  freeTextFlags,
  straightlining,
  checks,
  recordsSafe,
  aggregates,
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

  const overBudget = anonymised.locallySuppressed > anonymised.budget
  const stepLines = anonymised.steps.length
    ? anonymised.steps.map(
        (step) =>
          `- \`${step.column}\` ${step.action} to level ${step.level}, with ${step.rowsAtRisk} record(s) still in a class below k`,
      )
    : [
        overBudget
          ? '- **none accepted.** No single column reduced the number of at-risk records, so nothing was generalised and the shortfall fell entirely to suppression. That is the signature of a sample too small or too varied to publish at record level: publish aggregate counts instead, or raise `--k` and accept a much smaller table.'
          : '- none needed: the records at risk already fit within the suppression budget',
      ]

  const levelLines = anonymised.quasiIdentifiers.map((column) => {
    const level = anonymised.levels[column]
    const depth = (HIERARCHIES[column] ?? []).length
    const state = level === 0 ? 'as collected' : level > depth ? 'suppressed' : `generalised (level ${level})`
    return `| \`${column}\` | ${state} |`
  })

  return `# Disclosure report — State of Davao Web ${edition}

Generated ${runAt} by \`tools/export.mjs\` (shuffle seed \`${seed}\`).

| directory | contents | may leave |
|---|---|---|
| \`public/\` | aggregate counts, codebook${recordsSafe ? ', record-level table' : ''} | anywhere |
| \`internal/\` | every answer undamaged, open text linked to its record | the server, not the team |
| \`review/\` | open text, detached and flagged | only after a human reads it |
${recordsSafe ? '' : '| `unsafe/` | the record-level table, which failed its checks | **nowhere** |'}

${
  recordsSafe
    ? 'The record-level table passed every disclosure check and is in `public/`.'
    : '**The record-level table did not pass.** It is in `unsafe/` rather than `public/`, and `public/aggregates.csv` is what should be published in its place. See k-anonymity and residual risk below for why.'
}

\`aggregates.csv\` holds ${aggregates.rows} rows of one-way counts, ${aggregates.suppressedCells} of which
were suppressed for being below the small-cell threshold. Marginals are safe
where a record-level table is not: a count of who chose Tailwind discloses
nothing about any of them, and it is the combination of eight answers on one
row that identifies. They are computed from the full detail rather than from
the anonymised records, so generalising one column to protect one outlier does
not degrade that column's counts for everybody.

\`internal/\` is where the report is written from. It carries no timestamp, no
arrival order and no address, so it can exist somewhere other than the server;
it is not k-anonymised and its open text is still attached to its record, so it
cannot be published. Both halves of that are the point: \`public/aggregates.csv\`
holds one-way counts and cannot produce a single cross-tab, and a quote cannot
be attributed to a role without the row it came from.

## What went in

| | |
|---|---|
| responses | ${source.responses.length} |
| answer rows | ${[...source.answers.values()].reduce((n, rows) => n + rows.length, 0)} |
| revisions of the instrument | ${source.snapshots.length} |
| responses on an unknown revision | ${unknownRevision} |
| published columns | ${instrument.columns.length} |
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
- **Open text never travels in a published record.** \`review/freetext.csv\`
  carries the answers with no link to the record they came from, to each other,
  or to any demographic column. \`internal/freetext.csv\` keeps that link, which
  is exactly why it is internal. Write-in answers count as open text for the
  same reason a sentence does: a language nobody else here writes is a name.
- **Multi-select answers are sorted.** Tick order tracks the shuffled order the
  respondent was shown, which is a per-session fingerprint.

## k-anonymity

Target **k = ${anonymised.k}** over ${anonymised.quasiIdentifiers.length} quasi-identifiers:
${anonymised.quasiIdentifiers.map((c) => `\`${c}\``).join(', ')}.

Columns are generalised one at a time in a fixed order, cheapest to the
analysis first, and only while it helps: a step that leaves as many records at
risk as before is rolled back. Generalising stops once the records still at
risk fit within a suppression budget of **${anonymised.budget}** row(s), on the
grounds that blanking eight columns for one outlier costs the report less than
bucketing eight columns for everybody.

Steps taken:

${stepLines.join('\n')}

| column | final state |
|---|---|
${levelLines.join('\n')}

- equivalence classes: **${risk.classes}**
- smallest class: **${risk.smallestClass}**
- classes still below k: **${risk.classesBelowK}**
- records with every quasi-identifier locally suppressed: **${anonymised.locallySuppressed}** (${pct(anonymised.locallySuppressed, total)})

## Residual risk

These are the exposures k-anonymity does not close. Read them before publishing.

- **Unique published records: ${risk.uniqueRecords} of ${total} (${pct(risk.uniqueRecords, total)}).**
  Computed across *every* column, not just the quasi-identifiers. A unique
  combination of languages, frameworks and deployment targets identifies a
  person as surely as a job title does, and no amount of coarsening the
  declared quasi-identifiers touches it. If this number is not near zero, the
  wide table is not safe to publish as it stands: drop the high-cardinality
  multi-selects, or publish aggregate counts instead of rows.
- **Homogeneous classes: ${risk.homogeneousClasses}, covering ${risk.homogeneousRows} records.**
  Every member of these classes gave the same \`${SENSITIVE_COLUMN}\`. Nobody in
  them is identified, and all of them have their pay disclosed anyway.
- **Open text is not anonymised, only detached.** ${freeTextFlags.length} of
  ${freeText.length} answers matched a pattern that often means self-identification${
    reasons.size ? ` (${[...reasons].map(([reason, n]) => `${reason}: ${n}`).join(', ')})` : ''
  }. Detachment does not make a sentence like "the only backend dev at a Davao
  agritech startup" safe. **Read every open-text answer before any of it is
  quoted or released**, flagged or not.

## Data quality notes

- **Matrix straightlining: ${straightlining.straightlined} of ${straightlining.checked} complete grids** gave the
  same column on every row. Counted rather than dropped; the call is the
  analyst's. A six-row grid is the cheapest place in this survey to satisfice,
  and a report that quietly includes straight columns overstates whichever one
  they land on.
- **${unknownRevision} response(s) predate schema snapshots**, so their columns read
  \`UNKNOWN_REVISION\` rather than being decoded against a revision they may not
  have been asked from.
- \`NOT_ASKED\` means the question did not exist in that respondent's revision.
  It is not a skip, and averaging over it as though it were would understate
  every question added mid-edition.

## Checks

${checkTable(checks)}

## What this does not do

- It is a global-recode plus local-suppression scheme, not an optimal
  k-anonymiser, and it does not implement l-diversity or t-closeness.
- k-anonymity is enforced over the **declared** quasi-identifier set only. See
  the unique-record count above for what that leaves.
- It cannot tell whether an open-text answer identifies its author. It flags
  four patterns and defers to a human.
- It assumes the intruder's knowledge is the quasi-identifier set. Somebody who
  knows a respondent personally needs far less.
`
}
