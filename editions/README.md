# Editions — Canonical Release Store

This directory stores immutable, versioned, aggregate-only release bundles for
each annual edition of **State of Davao Web**.

> **Status:** No real or provisional 2026 numbers are committed here yet. A
> release bundle is added only after fieldwork closes, exclusions are verified,
> open text is reviewed internally for aggregate themes, and the owner approves
> publication.

## Directory layout

```
editions/
  README.md
  <year>/
    v1/
      aggregates.csv     One-way counts with k=5 complementary suppression
      codebook.json      Decoded labels, schema revisions, and mid-field cohorts
      disclosure.md      Public-safe privacy & disclosure summary
      methodology.md     Fieldwork window, recruitment, weighting & limits
      README.md          CC BY 4.0 dataset usage guide
      report.json        Structured report payload for the web app
      report.md          Standalone Markdown report
      manifest.json      Edition metadata, reproducibility hashes & SHA-256 sums
    v2/                  Corrections only (v1 remains intact)
```

## Aggregate-only guarantee & license

In accordance with the survey consent promise (*"Results are published only in
aggregate. No individual response is ever shared."*):

- **No `responses.csv`** and **no verbatim open-text responses** are ever
  committed to `editions/`.
- Every published count clears `k = 5`, with zero-vs-suppressed masking,
  complementary suppression, coarse rollups where needed, and cohort-scoped
  slices for mid-field option expansions.
- All published reports and aggregate datasets under `editions/` are licensed
  under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)** with
  attribution to State of Davao Web / webDavao. Repository source code remains
  MIT.

## Building & publishing a release

1. **Export from the live database (read-only)** using `tools/export.mjs`:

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

   Keep `export/2026/internal/` and `export/2026/review/` strictly local and
   uncommitted; delete them after the release is verified.

2. **Pack an immutable release bundle** using `tools/release.mjs`:

   ```bash
   node tools/release.mjs \
     --public export/2026/public \
     --editorial path/to/editorial.json \
     --methodology path/to/methodology.md \
     --out editions/2026/v1 \
     --version v1 \
     --commit $(git rev-parse --short HEAD)
   ```

3. **Verify checksums and disclosure invariants**:

   ```bash
   node tools/release.mjs --verify editions/2026/v1
   ```

## Corrections & immutability (`v1` -> `v2`)

Once published, a version directory (`editions/<year>/v1/`) is **never**
overwritten. `tools/release.mjs` enforces this by refusing to write into a
non-empty release directory unless `--force` is explicitly passed.

To issue a correction:

1. Re-run `export.mjs` and/or update `editorial.json` or `methodology.md`.
2. Add an entry describing the correction to `changelog` in `editorial.json`.
3. Pack a new directory (`editions/<year>/v2/`) with `--version v2`.
4. Verify with `node tools/release.mjs --verify editions/<year>/v2`.
5. Keep `v1/` intact so permanent URLs (`/data/<year>/v1/...` and
   `/<year>/data?version=v1`) remain reproducible while `/data/<year>/latest/...`
   points to `v2`.
