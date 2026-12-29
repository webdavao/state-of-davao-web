# State of Davao Web

Survey and report for the Davao web development community. A PocketBase backend
serving a schema-driven React survey.

```
backend/    PocketBase — API, collections, and the survey definition
frontend/   the survey app (React, Vite, TanStack Router/Query, shadcn/ui)
tests/      Playwright suites covering the API, the app, and Storybook
tools/      builds the analysable and publishable extracts of an edition
docs/       instrument review — the 2026 questions against the literature
```

The questions are **files, not database rows**:
`backend/schema/<edition>.json` is the source of truth, the API serves it, and
the frontend renders whatever it gets. Adding or rewording a question is a JSON
edit and a redeploy — no migration, no frontend change. See the project docs for the
rules that keep that working.

## Requirements

Node 22+, and Docker if you are deploying. PocketBase itself is downloaded
automatically by the test harness; for local development you need the binary
once (below).

## Running in development

Two processes. **Backend** first:

```bash
cd backend
# once: grab the version pinned in backend/Dockerfile
curl -sSL -o pb.zip https://github.com/pocketbase/pocketbase/releases/download/v0.39.10/pocketbase_0.39.10_linux_amd64.zip
unzip pb.zip pocketbase && rm pb.zip

./pocketbase serve       # http://127.0.0.1:8090 — migrations apply on first boot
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
cd frontend && npm test              # Vitest — validation core, sub-second
cd tests && npm install && npm test  # Playwright — API + end-to-end
cd tests && npm run test:storybook
```

Playwright starts PocketBase and Vite itself; nothing needs to be running first.

## Deploying

The image builds the frontend and serves it from PocketBase, so the API and the
app share one origin and there is no CORS or separate static host to manage:

```bash
docker build -f backend/Dockerfile -t sodw .
docker run -p 8090:8090 -v sodw_data:/pb/pb_data sodw
```

Build context is the repository root — the image builds `frontend/` itself, so
there is no "remember to build first" step to forget.

Only `/pb/pb_data` is writable, and it is the volume worth backing up: it holds
every response. The image runs as a non-root user and with `--automigrate=0`,
because collections are owned by the files in `backend/pb_migrations/`. **Change
collections in git, not in the Dashboard** — Dashboard edits cannot write their
migration file back.

### Without Docker

```bash
cd frontend && npm run build:pb   # builds, then copies dist/ to backend/pb_public/
cd ../backend && ./pocketbase serve --http=0.0.0.0:8090
```

`pb_public` is served at `/`, and PocketBase's `--indexFallback` resolves
client-side routes. `backend/pb_public/` is a build artifact and is gitignored.

### Going live

1. Set the real dates in the consent copy — the survey-period line was removed
   rather than ship the 2025 ones.
2. Rehost the consent banner image and set `sections[0].image`; the original was
   on Fillout's CDN and is gone.
3. Pretest with a handful of people thinking aloud, and fix what confuses them.
4. Flip `status` to `"open"` and redeploy.

Once responses exist, **stop rewording questions** — a change after that point is
indistinguishable from real year-over-year movement.

`docs/instrument-review-2026.md` checks the instrument against the survey
methodology literature. Its findings are applied as of `2026.2`; the section at
the end records what changed and what it costs.

## Publishing results

Never by hand, and never the raw database:

```bash
node tools/export.mjs --db backend/pb_data/data.db --edition 2026
```

It writes three tiers — `public/` to publish, `internal/` to write the report
from, `review/` for open text a human has to read — plus a disclosure report
saying what it did and what is still exposed. It will not put a record-level
table in `public/` that could identify a respondent. See `tools/README.md`, and
the disclosure section of `backend/README.md` for why the anonymity rules in
the schema are not on their own enough to release data.

## Environment

| variable | where | purpose |
|---|---|---|
| `VITE_POCKETBASE_URL` | frontend build | only when the backend is on another origin |
| `VITE_SURVEY_EDITION` | frontend build | which edition to collect; defaults to `2026` |
| `VITE_PROXY_TARGET` | frontend dev | backend to proxy `/api` to |
| `VITE_FIREBASE_*` | frontend build | analytics; unset means none at all |

Analytics is off unless Firebase is configured. Before turning it on, read the
anonymity trade-off in `frontend/README.md` — the consent copy promises no IP is
collected, and Firebase collects one.

## License

MIT. See [LICENSE](LICENSE).
