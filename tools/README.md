# tools

Builds the analysable and publishable extracts of one edition, and refuses to
build an unsafe one.

```bash
node tools/export.mjs --db backend/pb_data/data.db --edition 2026
cd tools && npm test
```

Zero dependencies: `node:sqlite`, Node 22+.

## Why this exists

`backend/README.md` covers the collection-level promise: no IP, no user agent,
no account, and a report-address list with no timestamp and no relation that is
never exported. That stops a respondent's answers being joined to their
*address*.

It does not stop them being joined to their *person*. No single answer here
identifies anybody; the combination does. In a city-scale community of a few
hundred respondents, "woman, 35-44, engineering manager, agritech, 51-200
people, Davao-based" is one person, and her salary band is on the same row.
That is a different problem with a different remedy, and this is the remedy.

## What it produces

```
export/2026/
  public/                 may go anywhere
    aggregates.csv        counts per question and answer, small cells suppressed
    responses.csv         one row per respondent — only if it passed its checks
    codebook.json         every key decoded, per revision of the questionnaire
    README.md             for whoever downloads it
  internal/               may leave the server, may not leave the team
    responses.csv         the same columns, undamaged
    freetext.csv          open text, linked to its record
  review/                 may go nowhere until a human has read it
    freetext.csv          open text, detached from everything
    freetext-flags.json   the ones a pattern says to look at first
  unsafe/                 appears only when the record table did not pass
  disclosure-report.md    what was done, and what is still exposed
```

Three tiers rather than two, because "internal" and "raw" are not the same
thing. The live `pb_data/data.db` holds submission times, arrival order and the
report-mailing-list addresses, so it never moves off the server. `internal/`
holds none of those and can therefore exist on a laptop — while still carrying
the combinations that identify people, so it stops at the team.

`internal/` is where the report is written from, and it has to exist: `public/`
holds one-way counts, so it cannot produce a single cross-tab, its small cells
are suppressed, and its open text is detached from anything that would let a
quote be attributed. Its columns match `public/responses.csv` exactly, so
diffing the two shows what anonymising cost.

It is all CSV. An internal *database* was the first shape and the wrong one: in
the stored one-row-per-answer form it pivots straight back to a wide record, so
it could never be made publishable, and in wide form it was the CSV beside it
with extra steps.

The directory a file lands in is the verdict. A record-level table that fails
its checks goes to `unsafe/`, not to `public/` with a warning attached —
warnings get skimmed and directories do not.

**`public/aggregates.csv` is safe at any sample size** and is what most of the
report needs. One-way counts disclose nothing about an individual: it is the
combination of eight answers on one row that identifies. Any non-zero count
below `k` is withheld, because "two people chose this" is a short enough list
to be a name: `count` goes empty and `suppressed` goes `true`.

**The record-level table usually is not safe**, and the report says so plainly
rather than quietly emitting it. That is not a bug in the tool or in the
survey: 220 respondents across twenty-odd categorical columns is simply not
publishable row by row.

## What it always does

- **Never reads `report_subscribers`.** Its physical row order is arrival
  order, so the address list is a monotone subsequence of the responses even
  with no shared column and no timestamp. Every statement the tool runs is
  logged and checked against that rule, so a future edit that adds a query
  fails the run rather than quietly widening what leaves.
- **Drops `created` and `updated`.** Submission time is a quasi-identifier on
  its own, and it re-links addresses to answers if the address list ever leaks.
- **Randomises row order and replaces ids**, in every output.
- **Detaches open text** in everything but `internal/` — from the record it
  came from, from the respondent's other open answers, and from every
  demographic column. Write-ins count as open text: a language nobody else
  here writes is a name.
- **Sorts multi-select values**, because tick order tracks the shuffled option
  order that respondent was shown.
- **Verifies every schema snapshot** re-hashes to its own hash, so option
  labels decode against the instrument each respondent actually saw and a
  question that did not exist yet reads `NOT_ASKED` rather than as a skip.

## Options

| flag | default | |
|---|---|---|
| `--db` | `backend/pb_data/data.db` | the live PocketBase database, opened read-only |
| `--edition` | `2026` | |
| `--out` | `export/<edition>` | |
| `--k` | `5` | minimum equivalence-class size |
| `--qi` | eight demographic columns | what k is enforced over |
| `--drop` | none | columns to leave out of the record table only; they stay in the aggregates |
| `--seed` | random | fixes the shuffle, for a reproducible run |
| `--allow-unsafe` | off | exit 0 despite failures. Files still land where their checks put them — this silences the gate, it does not move the table into `public/` |

## The output is meant to be loaded, not admired

RFC 4180, UTF-8, `\n` line endings, so `pd.read_csv` and `read_csv` in duckdb
work with no arguments. Three decisions come out of that:

- **A withheld count is an empty cell plus a `suppressed` flag, never a word in
  the number column.** This is the sharpest edge here and it was in the first
  version: with `SUPPRESSED` in `count`, pandas types the column as text and
  `.sum()` **concatenates every value into a string** rather than raising. A
  wrong total with no error beats an error for the worst outcome available, so
  a test now asserts every cell of `count` is a number or empty.
- **`codebook.json` carries a `columns` list** giving each column's type,
  whether it is a clean number, and which sentinel words actually occur in it —
  measured from the file, not from what the type would allow. `NOT_ASKED` is
  the one that matters: it is not a skip, and treating it as one understates
  every question added partway through an edition.
- **Only `review/freetext.csv` carries a byte-order mark**, because it is the
  one file a person opens rather than loads, and Excel reads a UTF-8 CSV as the
  local codepage without one. Bisaya and `₱` survive; every other file stays
  BOM-free so a naive parser does not choke on the header.

Verified against pandas 3 and duckdb 1.5, including a round-trip of free text
containing quotes, commas, newlines and non-ASCII. Not verified in R or Excel,
which have no runtime here.

## Reading the checks

A **FAIL** holds a file back. A `warn` is a judgement the tool cannot make for
you.

The distinction matters more than it looks. Two findings will have something to
say on essentially every run — records unique across all columns, and open text
needing a human — and gating on either would mean the tool never passes, which
teaches whoever runs it to reach for `--allow-unsafe` and stop reading. They
are warnings so that a **FAIL** still means something.

## Getting to a publishable record-level table

In order of how much they cost the analysis:

1. `--drop` the high-cardinality multi-selects. `languages`, `want_to_learn`
   and the rest are near-unique per respondent and k-anonymity over the
   declared identifiers never sees them.
2. Narrow `--qi` to the columns an intruder plausibly knows.
3. Raise `--k`.
4. Publish `aggregates.csv` and no record-level table at all. This is a normal
   answer, not a failure.

## What it does not do

- Global recoding plus local suppression, not an optimal k-anonymiser. No
  l-diversity, no t-closeness, no differential privacy.
- k is enforced over the **declared** quasi-identifiers only. The unique-record
  count in the report is what that leaves.
- It cannot tell whether an open-text answer identifies its author. It flags
  four patterns and defers to a human. **Read every open-text answer before any
  of it is quoted**, flagged or not: detachment does not make "the only backend
  dev at a Davao agritech startup" safe.
- It assumes the intruder knows the quasi-identifier set. Someone who knows a
  respondent personally needs far less.
