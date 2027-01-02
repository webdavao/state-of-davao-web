# State of Davao Web

Survey and report for the Davao web development community. A single Go binary
(PocketBase + [PBSSR](https://github.com/nedpals/pbssr)) serving the API and a
schema-driven, server-rendered React survey from one origin.

```
cmd/sodw/   Go binary entrypoint (serve + prerender, embeds frontend/dist + reports/)
backend/    Go packages (server/, survey/, results/), migrations, and survey schemas
reports/    immutable published data bundles (data/v<n>/) and frozen sites (site/)
frontend/   survey & editorial report app (React, Vite, TanStack Router/Query, PBSSR)
tests/      Playwright suites covering the API, SSR, results routes, app, and Storybook
tools/      aggregate-only exporter (export.mjs) and release packer/verifier (release.mjs)
docs/       instrument review and data-retention policy
```

The questions are **files, not database rows**:
`backend/schema/<edition>.json` is the source of truth, the API serves it, and
the frontend renders whatever it gets. Adding or rewording a question is a JSON
edit and a redeploy; no migration, no frontend change.

## Requirements

Go 1.27+, Node 24+, and Docker if you are deploying.

## Running in development

Two processes. **Backend** first (from the repo root):

```bash
go run ./cmd/sodw serve --dev   # http://127.0.0.1:8090 (migrations apply on first boot)
```

Then the **frontend**:

```bash
cd frontend
npm install
npm run dev              # http://localhost:5173
```

`/api` is proxied to the backend in dev, so the app stays same-origin and needs
no CORS setup. Override the target with `VITE_PROXY_TARGET` if the backend is on
another port.

**The survey ships as `"status": "draft"`**, which renders a "not open yet"
notice instead of the form. Flip `backend/schema/2026.json` to `"open"` to fill
it in locally. Create the first admin at `http://127.0.0.1:8090/_/`.

### Working on components

```bash
cd frontend && npm run storybook     # http://localhost:6006
```

Every question type has a story, no backend required. Faster than walking the
form to reach the state you care about.

## Tests

```bash
cd frontend && npm test && npm run lint && npm run build
go run github.com/nedpals/pbssr/cmd/pbssr-check@v0.1.1 -dir frontend/dist -compile-only
go test -race -v ./...
cd tests && npm install && npm test   # Playwright: API, SSR, and end-to-end
cd tests && npm run test:storybook
```

Playwright builds `frontend/` if needed, compiles `./cmd/sodw`, and runs every
end-to-end suite against that single Go/PBSSR binary; nothing needs to be
running first.

## Deploying

The image builds the frontend, embeds `frontend/dist/` into `/pb/sodw`, and
serves the API, server-rendered routes, and client assets from one origin so
there is no CORS or separate static host to manage:

```bash
docker build -f backend/Dockerfile -t sodw .
docker run -p 8090:8090 -v sodw_data:/pb/pb_data sodw
```

Build context is the repository root. The image builds `frontend/` itself, so
there is no "remember to build first" step to forget.

Only `/pb/pb_data` is writable, and it is the volume worth backing up: it holds
every response. The image runs as a non-root user and does not register
`migratecmd` (automigration file generation is off), because collections are
owned by the files in `backend/pb_migrations/`. **Change collections in git,
not in the Dashboard.** Dashboard edits cannot write their migration file back.

### Without Docker

```bash
cd frontend && npm run build
cd .. && go build -o sodw ./cmd/sodw
./sodw serve --http=0.0.0.0:8090 \
  --migrations-dir=backend/pb_migrations --schema-dir=backend/schema
```

`dist.go` embeds `frontend/dist/` (both `client/` and `server/ssr/`) directly
into the `sodw` binary. `frontend/dist/.gitkeep` stays tracked so `go:embed`
works on a fresh checkout; the built contents stay gitignored.

### Going live

1. Set the real dates in the consent copy (the survey-period line was removed
   so the 2025 dates would not ship by mistake).
2. Rehost the consent banner image and set `sections[0].image`; the original was
   on Fillout's CDN and is gone.
3. Pretest with a handful of people thinking aloud, and fix what confuses them.
4. Flip `status` to `"open"` and redeploy.

Once responses exist, **stop rewording questions.** A change after that point is
indistinguishable from real year-over-year movement.

`docs/instrument-review-2026.md` checks the instrument against the survey
methodology literature. Its findings are applied as of `2026.2`; the section at
the end records what changed and what it costs.

## Publishing results

Never by hand, and never the raw database. First export read-only from the live
PocketBase database:

```bash
node tools/export.mjs --db backend/pb_data/data.db --edition 2026 --k 5
```

`public/` is strictly aggregate-only (`aggregates.csv` with `k = 5`
complementary suppression, zero-vs-suppressed masking, coarse rollups, and
mid-field cohorts, plus `codebook.json`, `export-meta.json`, `disclosure.md`,
and `README.md`). Working files in `internal/` and `review/` stay local and are
never committed or published.

Pack and verify an immutable release bundle under `reports/<year>/data/v<n>/`:

```bash
node tools/release.mjs \
  --public export/2026/public \
  --editorial path/to/editorial.json \
  --methodology path/to/methodology.md \
  --out reports/2026/data/v1 \
  --version v1
node tools/release.mjs --verify reports/2026/data/v1
```

Freeze a single edition into a self-contained static snapshot under
`reports/<year>/site/` (rewriting its bundled assets to `/<year>/_assets/...`):

```bash
cd frontend && npm run build && cd ..
go run ./cmd/sodw prerender --edition 2026 --reports-dir reports --public-dir frontend/dist
```

To preview the editorial report UI locally before real data is published (strictly
dev-only, excluded from production builds):

```bash
cd frontend && VITE_REPORT_PREVIEW=synthetic npm run dev
```

To export a standalone static archive of results pages and companion open-data
files (`/data/*`, `/{year}/report.md`, `/llms.txt`, `/sitemap.xml`):

```bash
cd frontend && npm run build && cd ..
go run ./cmd/sodw prerender --out dist-static --public-dir frontend/dist
```

See [reports/README.md](reports/README.md), [tools/README.md](tools/README.md),
[docs/data-retention-policy.md](docs/data-retention-policy.md), and
[DESIGN.md](DESIGN.md).

## Environment

| variable | where | purpose |
|---|---|---|
| `APP_ORIGIN` | server runtime | canonical public origin for SSR requests (defaults to `Meta.AppURL`, then `https://state.webdavao.org`) |
| `VITE_POCKETBASE_URL` | frontend build | only when the backend is on another origin |
| `VITE_SURVEY_EDITION` | frontend build | which edition to collect; defaults to `2026` |
| `VITE_PROXY_TARGET` | frontend dev | backend to proxy `/api` to |
| `VITE_FIREBASE_*` | frontend build | analytics; unset means none at all |

Analytics is off unless Firebase is configured. Before turning it on, read the
anonymity trade-off in `frontend/README.md`: the consent copy promises no IP is
collected, and Firebase collects one.

## License

MIT. See [LICENSE](LICENSE).
