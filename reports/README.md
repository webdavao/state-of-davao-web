# Report archive

This directory stores published editions of State of Davao Web. Each edition
keeps its immutable aggregate data bundle and its frozen prerendered site
together under `reports/<year>/`.

Status: no real or provisional 2026 data is committed here yet. Files are added
after fieldwork closes, exclusions are verified, open text is reviewed
internally for aggregate themes, and the owner approves publication.

## Directory layout

```
reports/
  README.md
  <year>/
    data/
      v1/
        aggregates.csv   Raw one-way counts with k=5 complementary suppression
        codebook.json    Decoded labels, schema revisions, and mid-field cohorts
        disclosure.md    Public privacy and disclosure summary
        methodology.md   Fieldwork window, recruitment, weighting, and limits
        README.md        CC BY 4.0 dataset usage guide
        report.json      Canonical pre-normalized report payload for the site
        report.md        Standalone Markdown report
        manifest.json    Flat edition metadata, schema cohorts, and checksums
      v2/                Corrections only; v1 remains intact
    site/
      index.html         Frozen self-contained prerendered edition pages
      _assets/           Bundled CSS, JS, and fonts referenced by site HTML
```

## Canonical `manifest.json` and `report.json`

`tools/release.mjs` normalizes flexible `editorial.json` input once at pack
time and writes a single flat schema for both the Go backend and the frontend.
`aggregates.csv` stays untouched as raw counts with `k = 5` suppression flags
and empty strings for suppressed cells.

### `manifest.json`

All fields live at the top level (no nested `fieldworkWindow`, `sample`,
`disclosure`, or `reproducibility` wrappers):

- `edition`, `version`, `title`, `publishedAt` (`YYYY-MM-DD`)
- `fieldworkLabel`, `fieldworkStart`, `fieldworkEnd`
- `verifiedResponses`, `excludedCount`, `excludedNote`, `recruitment`
- `kThreshold` (positive integer), `aggregateRows`, `suppressedCells`
- `recordLevelPublished` (always `false`)
- `openTextPolicy`
- `license` (`{ name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" }`)
- `exportCommit` (string, may be empty), `shuffleSeed` (stringified seed)
- `schemaCohorts`: array of `{ label, schemaHash, fieldworkWindow, responses, notes? }`
- `files`: sorted array of `{ name, description, format, contentType, sizeBytes, sha256 }`
  where `format` is `"CSV"`, `"JSON"`, `"Markdown"`, or `"File"` and `sizeBytes`
  is an integer byte count
- `changelog`: array of `{ version, date, summary, errata? }`

### `report.json`

- `edition`, `version`, `isSyntheticDemo` (`false`), `title`, `subtitle`,
  `publishedAt`, `fieldworkLabel`, `verifiedResponses`, `kThreshold`, `license`
- `optInCaveat`: string (from `optInCaveat` or `caveatBanner`)
- `takeaways`: array of `{ id, finding, basis, action, sectionId? }`
- `commitments`: array of `{ title, timeline, detail }` (from `commitments` or
  `communityActions`)
- `chapters`: array of `{ id, title, lead, sections }`; `chapter.themes` is
  converted into a section with `presentation: "themes"`, `status: "published"`,
  and `asked: verifiedResponses` inside `chapter.sections`
- `methodologySummary`, `disclosureSummary`, `limitations`: string arrays

Each data section in `chapter.sections` contains `id`, `questionKey`, optional
`row` and `cohort`, `title`, `summary`, `status` (`"published"`, `"coarsened"`,
or `"withheld"`), `presentation` (`"bars_and_table"`, `"table_only"`, or
`"themes"`), `multipleChoice`, `asked`, `notAsked`, `level`, `cohortNote`,
`coarsenedNote`, `withheldReason`, `footnote`, and `items`.

Each item in `items` includes precomputed chart values:

- `key`, `label`, `count`, `sharePct`, `barWidthPct`, `suppressed`, optional `note`
- `sharePct`: `Math.round((count / asked) * 1000) / 10` when unsuppressed and
  `asked > 0`; `null` otherwise
- `barWidthPct`: `Math.max(2, Math.round((count / maxCount) * 1000) / 10)` when
  unsuppressed and `maxCount > 0` (where `maxCount` is the largest unsuppressed
  count in the section); `0` otherwise
- Suppressed items always have `count: null`, `sharePct: null`,
  `barWidthPct: 0`, and `suppressed: true`

## Release and freeze workflow

1. Export from the live database (read-only):

   ```bash
   node tools/export.mjs \
     --db backend/pb_data/data.db \
     --edition 2026 \
     --out export/2026 \
     --k 5 \
     --seed <integer> \
     --excluded-count <n> \
     --excluded-note "owner/test submissions"
   ```

   Keep `export/2026/internal/` and `export/2026/review/` local and
   uncommitted; delete them after verifying the release.

2. Pack an immutable aggregate bundle:

   ```bash
   node tools/release.mjs \
     --public export/2026/public \
     --editorial path/to/editorial.json \
     --methodology path/to/methodology.md \
     --out reports/2026/data/v1 \
     --version v1 \
     --commit $(git rev-parse --short HEAD)
   ```

3. Verify checksums, canonical fields, and suppression invariants:

   ```bash
   node tools/release.mjs --verify reports/2026/data/v1
   ```

4. Freeze the prerendered site into `reports/2026/site/`:

   ```bash
   sodw prerender --edition 2026
   ```

## Immutability and corrections

Once published, `reports/<year>/data/v1/` is not overwritten. `tools/release.mjs`
refuses to write into a non-empty release directory unless `--force` is passed.

To publish a correction:

1. Re-run `export.mjs`, update `editorial.json` or `methodology.md`, or both.
2. Add an entry to `changelog` in `editorial.json`.
3. Pack `reports/<year>/data/v2/` with `--version v2`.
4. Verify with `node tools/release.mjs --verify reports/<year>/data/v2`.
5. Keep `v1/` intact so permanent URLs (`/data/<year>/v1/...` and
   `/<year>/data?version=v1`) stay reproducible while `/data/<year>/latest/...`
   serves `v2`.
6. Re-run `sodw prerender --edition <year>` to refresh `reports/<year>/site/`.

## Aggregate-only guarantee and license

Under the survey consent promise ("Results are published only in aggregate. No
individual response is ever shared."):

- No `responses.csv`, `freetext.csv`, or verbatim open-text quotes are committed
  to `reports/`.
- Every published count clears `k = 5`, with zero-vs-suppressed masking,
  complementary suppression, coarse rollups where needed, and cohort-scoped
  slices for mid-field option expansions.
- Published reports and aggregate datasets under `reports/` are licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with attribution to
  State of Davao Web / webDavao. Repository source code remains MIT.
