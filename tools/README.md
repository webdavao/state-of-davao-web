# tools

Builds the aggregate-only public extract, internal organizer working files, and
versioned release bundles for each survey edition.

```bash
node tools/export.mjs --db backend/pb_data/data.db --edition 2026
node tools/release.mjs --public export/2026/public --editorial editorial.json --methodology methodology.md --out reports/2026/data/v1 --version v1
node tools/release.mjs --verify reports/2026/data/v1
cd tools && npm test
```

Zero dependencies: `node:sqlite`, Node 22+.

## Why this exists

`backend/README.md` covers collection privacy: no IP, no user agent, no
account, and a report-address list with no timestamp and no relation that is
never exported. The 2026 survey consent form adds:

> *"Results are published only in aggregate. No individual response is ever shared."*

Because of that promise, `tools/export.mjs` never publishes `responses.csv` or
verbatim open text. Public output is aggregate only with `k = 5` suppression,
zero-vs-suppressed masking, complementary suppression, coarse rollups, and
mid-field cohort rows.

## What `export.mjs` produces

```
export/2026/
  public/                 aggregate-only release inputs (CC BY 4.0)
    aggregates.csv        counts with k suppression, masking, rollups, and cohorts
    codebook.json         decoded keys, revisions, and cohort metadata
    export-meta.json      seed, k, verified N, exclusion count/note, schema hashes
    disclosure.md         public-safe disclosure summary
    README.md             CC BY 4.0 dataset guide
  internal/               organizer-only, never committed or published
    responses.csv         one row per respondent, undamaged
    freetext.csv          open text, linked to its record
  review/                 organizer-only, never published verbatim
    freetext.csv          open text, detached (UTF-8 with BOM for Excel)
    freetext-flags.json   pattern matches to inspect first
  disclosure-report.md    internal full audit (including record-level risk sim)
```

## Export options

| flag | default | description |
|---|---|---|
| `--db` | `backend/pb_data/data.db` | live PocketBase database, opened read-only |
| `--edition` | `2026` | edition code |
| `--out` | `export/<edition>` | output directory |
| `--k` | `5` | minimum publishable cell count |
| `--qi` | eight demographic columns | quasi-identifiers for internal risk audit |
| `--seed` | random | fixes shuffle seed for reproducible runs |
| `--excluded-count` | `0` | aggregate count of excluded test submissions |
| `--excluded-note` | `""` | short note recorded in `export-meta.json` and `disclosure.md` |
| `--allow-unsafe` | off | exit 0 despite failing checks (never emits `public/responses.csv`) |

## Packing and verifying a release (`release.mjs`)

```bash
# Pack an immutable aggregate bundle
node tools/release.mjs \
  --public export/2026/public \
  --editorial path/to/editorial.json \
  --methodology path/to/methodology.md \
  --out reports/2026/data/v1 \
  --version v1 \
  --commit $(git rev-parse --short HEAD)

# Verify checksums, canonical schema, and suppression invariants
node tools/release.mjs --verify reports/2026/data/v1
```

`release.mjs` refuses to overwrite a non-empty release directory unless
`--force` is passed. Corrections mint `v2` alongside `v1`.

During packing, `release.mjs`:

- validates numeric citations in `editorial.json` against `aggregates.csv`
- scans editorial strings for emails, phone numbers, respondent IDs, markdown
  blockquotes, and raw quote keys
- emits canonical flat `manifest.json` and pre-normalized `report.json` with
  precomputed `sharePct` and `barWidthPct`
- copies `aggregates.csv` untouched with raw counts and `k` suppression flags
- generates `report.md` and records `sizeBytes` plus SHA-256 checksums for
  every file in `manifest.json`

`--verify` checks file checksums and byte sizes, requires
`recordLevelPublished === false` and a positive integer `kThreshold`, rejects
forbidden or unlisted files, audits `aggregates.csv`, and cross-checks every
item's `count`, `sharePct`, and `barWidthPct` in `report.json` against
`aggregates.csv`.

## Output conventions

- CSV files use RFC 4180 UTF-8 with `\n` line endings (only
  `review/freetext.csv` adds a BOM for Excel).
- Suppressed counts in `aggregates.csv` are empty strings (`""`), keeping the
  `count` column strictly numeric (`^\d*$`).
- `AGGREGATE_COLUMNS` is
  `question,row,value,count,suppressed,asked,not_asked,cohort,level`.
- Every known option key (plus `(skipped)` when present) is emitted. Zero
  counts are masked identically to `1..k-1`, and suppressed rows are sorted
  alphabetically by key.
- Mutually exclusive questions (`single_choice`, `scale`, `boolean`, `matrix`)
  suppress all rows when `asked < k`. Otherwise, whenever one row is suppressed
  or `0 < hiddenTotal < k`, the smallest visible row is suppressed iteratively.
- Coarse rollups (`level = coarse`) are emitted for groupable questions
  (`monthly_salary_php`, `age_range`, `experience_years`, `company_size`,
  `industry`, `employer_location`, `location`) when `collected` has zero
  publishable non-skipped cells.
- Mid-field cohorts (`cohort`) are emitted alongside pooled rows when a
  question's option list expanded across `schema_snapshots`.
