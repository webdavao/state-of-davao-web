# Backend

Go + PocketBase + PBSSR backend behind the State of Davao Web survey. The
executable entrypoint lives at `cmd/sodw/main.go` and embeds `frontend/dist/`
via root `dist.go` and `reports/` via root `reports.go`.

```
backend/
  Dockerfile
  entrypoint.sh
  schema/2026.json          the questions — the living survey definition
  pb_migrations/            collections (responses, answers, report_subscribers, schema_snapshots)
  results/                  immutable published editions store, downloads, llms.txt, sitemap.xml
  server/                   PocketBase wiring, X-Robots-Tag middleware, PBSSR site mount
  survey/                   schema loading, hashing, validation, persistence, HTTP routes
```

## The schema file

Hand-authored. Nothing generates it, so it is laid out to be edited directly:

```jsonc
{
  "edition": "2026",
  "version": "2026.1",       // bump when wording changes; stored on each response
  "title": "State of Davao Web 2026",
  "status": "draft",         // draft | open | closed — submissions need "open"

  "sections": [
    {
      "key": "about_you",
      "title": "About you",
      "description": "markdown, rendered under the section title",
      "note": "callout box",
      "questions": [
        {
          "key": "experience_years",   // stable; this is what answers are keyed by
          "type": "single_choice",
          "title": "How many years…",
          "help": "shown under the question",
          "required": true,
          "options": [{ "key": "lt_1", "label": "Less than 1 year" }]
        }
      ]
    }
  ],

  "closing": { "title": "Daghang salamat.", "body": "markdown" }
}
```

`description`, `note`, `help`, `lead.body` and `closing.body` are markdown — the
frontend is expected to render them.

Question types: `single_choice`, `multi_choice`, `boolean`, `text`, `long_text`,
`scale`, `matrix`, `email`.

Optional per question:

| field | effect |
|---|---|
| `help` | guidance shown with the question |
| `lead` | `{title, body}` sub-heading rendered *before* this question |
| `maxSelect` / `minSelect` | bounds on `multi_choice`; equal values mean "exactly N" (`job_priorities` is 3) |
| `allowOther` | offers a write-in option on a choice question |
| `otherLabel` | label for that option; defaults to "Other" |
| `shuffle` | present the options (or a matrix's rows) in a per-respondent random order |
| `showWhen` | `{question, equals}` or `{question, notEquals}` — asked only when that holds |
| `scale` | `{min, max, minLabel, maxLabel, labels}` for `scale` |
| `rows`/`columns`/`multiple` | for `matrix` |
| `role` | `consent` must be answered `true`; `report_email` is diverted to `report_subscribers` |

An option may carry `pin: true`, which holds it at the end of a shuffled list.
It is for escapes — "none of these", "I am not currently working" — which read
as ordinary options when shuffled into the middle. No effect without `shuffle`.

`equals` and `notEquals` differ on an **unanswered** gate: `equals` hides,
because nothing has matched yet; `notEquals` shows, because nothing has ruled
it out. So gate an add-on branch with `equals` (`ai_used`), and use `notEquals`
to withdraw a question from the few people it cannot apply to
(`job_satisfaction`) without also withdrawing it from everyone who skipped the
gate. Both accept a single key or a list.

`scale.labels` is one label per point. Fully labelled scales measure better
than endpoint-labelled ones, since otherwise each respondent invents their own
meaning for the middle. `minLabel`/`maxLabel` stay as the fallback for a client
that predates the field, and a `labels` array of the wrong length is ignored
rather than trusted.

**Never `shuffle` an ordered list.** Salary bands, experience, company size,
age, frequency and both rating scales carry their meaning in their order.
Matrix *columns* are such a scale, which is why `shuffle` on a matrix reorders
its rows and never its columns.

`role` is how the two special questions are marked, so nothing is identified by
hard-coded key.

### Write-in answers

`allowOther` adds an `other` option. What the respondent typed travels as a
sibling payload entry rather than inside the answer, so a multi-select stays a
plain array of option keys either way. The `__` separator is deliberate:
react-hook-form reads a dot as a nested path and would drop it.

```jsonc
{
  "primary_editor": "other",
  "primary_editor__other": "Helix",

  "languages": ["javascript", "other"],
  "languages__other": "Elixir"
}
```

It is stored as `value_key = "other"` with the text in `value_text`, so counting
by option still works and every write-in for a question reads out of one query:

```sql
SELECT value_text, COUNT(*) FROM answers
WHERE question_key = 'primary_editor' AND value_key = 'other'
GROUP BY value_text ORDER BY 2 DESC;
```

`other` is reserved: no schema may define an option with that key. Choosing it
without text, or sending text without choosing it, are both rejected.

## The core idea: questions are files, answers are rows

Questions are **not** stored in the database. Each edition is a JSON file in
`schema/`, served straight from disk. The database only ever stores answers,
keyed by the stable `key` values from those files.

That split is what makes later editions cheap. Reword a question, reorder a
section, add or drop options — edit the JSON and redeploy, with no migration and
no backfill. Answers whose `question_key` survived stay directly comparable
across editions.

The rule that keeps this working: **a key means a question**. Keep the key when
the meaning is the same, even if the wording changes. Mint a new key when the
meaning changes, even if the wording is identical. Analysis groups by key, so
reusing a key for a different question silently merges two things that are not
the same.

## The response model

One row per *atomic* answer, in `answers`:

| column | holds |
|---|---|
| `response` | relation to the parent `responses` row (cascade delete) |
| `edition` | denormalised, so cross-edition aggregates need no join |
| `question_key` | e.g. `monthly_salary_php` |
| `row_key` | matrix row (e.g. `react`), empty otherwise |
| `value_key` | chosen option key |
| `value_text` | free text |
| `value_number` | numeric scales |

The parent row carries `edition`, `schema_version`, `schema_hash`, `source` and
`created`.

A multi-select writes one row per selected option; a matrix writes one row per
row/column pair. That is what keeps analysis a plain `GROUP BY` instead of
unpacking JSON:

```sql
-- how many picked each language, this edition
SELECT value_key, COUNT(*) FROM answers
WHERE edition = '2026' AND question_key = 'languages'
GROUP BY value_key ORDER BY 2 DESC;

-- matrix breakdown: sentiment per framework
SELECT row_key, value_key, COUNT(*) FROM answers
WHERE edition = '2026' AND question_key = 'frontend_frameworks'
GROUP BY row_key, value_key;

-- a scale
SELECT AVG(value_number) FROM answers
WHERE edition = '2026' AND question_key = 'job_satisfaction';

-- the same question across every edition it appeared in
SELECT edition, value_key, COUNT(*) FROM answers
WHERE question_key = 'experience_years'
GROUP BY edition, value_key;
```

`idx_answers_analysis (edition, question_key, value_key)` covers the first shape
entirely — SQLite answers it from the index without touching the table.

Ordered answers (salary bands, experience, age) use range-style keys like
`under_30k`, `30k_50k`, `11_plus` so they sort sensibly. The 1–5 community rating
uses `"1"`–`"5"` so it can be cast and averaged.

## Which questions a response was collected from

`schema_version` is hand-typed, so it does not identify the instrument: the 2026
edition ran `"2026.1"` across edits that added a whole question and retired an
option key from `heard_about`. Left at that, the database cannot tell a skipped
question from one that had not been written yet, and a stored option key can
decode to nothing.

So every response also carries `schema_hash`: the sha256 of the edition file
with its keys sorted and `status` removed. It is derived rather than typed, so
it cannot be forgotten, and reformatting or opening the survey does not mint a
false revision while any change to a question, option, row or word does.

`schema_snapshots` keeps the instrument each hash stands for, written the first
time a response is recorded against it. What is stored is the canonical JSON
text that was hashed, so a snapshot verifies itself:

```sql
-- how many responses saw each revision, and what that revision asked
SELECT r.schema_hash, s.version, COUNT(*)
FROM responses r JOIN schema_snapshots s
  ON s.hash = r.schema_hash AND s.edition = r.edition
GROUP BY r.schema_hash;
```

Analysis reads option labels out of the snapshot for the response's own
revision, not out of the current file, so an option retired mid-edition still
decodes. Rows predating the snapshots carry a blank `schema_hash`: the revision
is unknown rather than assumed.

## Anonymity is enforced by the schema, not by convention

The survey promises respondents full anonymity, so:

- `responses` stores no IP, user agent, account or any other identifier.
- The optional report email address goes to **`report_subscribers`**, which has
  no relation to `responses` and no shared identifier. An address handed over to
  receive the report cannot be joined back to that person's answers.
- Every collection is superuser-only over REST (`listRule` … `deleteRule` all
  null). `POST /api/survey/submit` is the only public write path.

Having no relation is not on its own what makes the two unjoinable. A
respondent's answers and their address are created by one request, so anything
recording *when* or *in what order* rebuilds the link without a foreign key.
Two such channels exist.

The first is timing. A subscriber row carrying its own `created`, written inside
the response transaction, lands a few milliseconds from the response and a
nearest-timestamp join re-identifies every subscriber. So the column does not
exist and the write happens after that transaction closes. The same reasoning
is why PocketBase's own request log stores no IP
(`pb_migrations/1785974400_no_request_ip_logging.js`).

The second is row order, and it is open. Physical order is arrival order, the
same sequence as `responses`: the subscriber rows are a monotone subsequence of
the response rows, so anyone holding the raw file narrows each address to a
short window of responses. Closing it in the database means keeping the table
sorted, which costs a full rewrite per address.

**`report_subscribers` therefore stays out of every export, and `pb_data/` never
leaves the server.** Include the address list in a dump and row order alone
undoes the promise in the consent copy — and since every collection lives in
one `data.db`, copying that file anywhere copies the addresses with it.
Analysis works from the extract `tools/export.mjs` builds, which is the same
answers with the timestamps, the arrival order and the address list gone.

If you later add a field that could identify a respondent, that promise breaks —
the consent copy in `schema/2026.json` is a commitment, not boilerplate.

### The rules above are not enough to publish a dataset

Everything so far stops a respondent's answers being joined to their *address*.
It does not stop them being joined to their *person*, and the closing copy
promises an open dataset.

No single answer here identifies anybody; the combination does.
`age_range` × `gender_identity` × `primary_role` × `experience_years` ×
`company_size` × `industry` × `employer_location` describes one person in a
community this size, and `monthly_salary_php` is on the same row. Open text is
worse: "the only backend dev at a Davao agritech startup" identifies its author
to anyone in the scene, whatever the row around it says.

So nothing is published by hand. `tools/export.mjs` builds the extracts, applies
k-anonymity, holds open text back for review, and writes a disclosure report
saying what it could not fix. It refuses to put a record-level table in
`public/` that does not pass. See `tools/README.md`.

It emits three tiers, because "internal" and "raw" are not the same thing.
`internal/` is the undamaged copy the report is written from; it carries no
timestamps, no arrival order and no addresses, so unlike `pb_data/` it can
exist on a laptop, and it is still full of combinations that identify people,
so it stops at the team. `public/` is what goes out. `review/` is open text
waiting on a human.

Two rules follow, and they belong here rather than in that tool:

- **Nothing leaves this database except through that tool.** A hand-written
  `SELECT` piped to CSV carries timestamps, arrival order and free text, and
  `cp pb_data/data.db` carries the mailing list.
- **Aggregate counts are the default deliverable.** A record-level table from a
  survey this size usually cannot be published at all, and that is a normal
  outcome rather than a problem to work around.

## Serving the app

`backend/server/server.go` mounts the frontend via `github.com/nedpals/pbssr`
and `github.com/nedpals/pbssr/pocketbase`. In production, `dist.go` embeds
`frontend/dist/` (`client/` and `server/ssr/`) directly into `/pb/sodw`:

- `/` , `/editions`, `/{edition}`, and `/{edition}/data` (for 4-digit edition
  years) are server-rendered and cached in memory for 60s
  (stale-while-revalidate 5m) outside `--dev`.
- `/survey` is server-rendered on every request (bypassing cache) with fresh
  option-order seeds and preloaded schema data.
- Unknown paths return HTTP `404` HTML with the not-found page and no
  `rel="canonical"`.
- Private server bundle paths under `/server/ssr/` always return `404`.
- SSR subrequests may only call `GET /api/survey/editions`,
  `GET /api/survey/schema/{edition}`, `GET /api/results/editions`, and
  `GET /api/results/{edition}` via `fetch.AllowRoutes`.
- `/_/` and `/api/` are sent with `X-Robots-Tag: noindex, nofollow`, and
  `frontend/public/robots.txt` disallows both. The header is what does the work:
  the site sits behind Cloudflare, which serves its own managed robots.txt, so
  ours cannot be assumed to reach a crawler.

The published reports archive (`--reports-dir`, defaulting to `reports/` in dev
or embedded via `reports.go` in production) never touches PocketBase's database.
Each edition year directory holds immutable data releases under
`YYYY/data/vN/` (containing valid `manifest.json` and `report.json` files) and
an optional frozen static site under `YYYY/site/`. Only allowlisted data
artifacts (`aggregates.csv`, `codebook.json`, `report.json`, `report.md`,
`methodology.md`, `disclosure.md`, `manifest.json`, `README.md`) are served.

Live edition ownership comes from `frontend-manifest.json` (`{"liveEditions": ["2026"]}`)
at the root of `frontend/dist/` or inside the PBSSR client directory
(`frontend/dist/client/frontend-manifest.json`, copied from `frontend/public/`).
Editions listed there fall through to PBSSR.
Any other 4-digit year checks `reports/<year>/site/` for a frozen snapshot
(`index.html`, `data/index.html`, and `_assets/...`). If `frontend-manifest.json`
is missing or invalid, Go serves frozen snapshots for every edition that has
one. Missing paths under `/{year}/_assets/` return `404` and do not fall through
to PBSSR.

Legacy JS hooks are explicitly disabled (`HooksDir: ""`,
`HooksFilesPattern: "a^"`) so a stale `pb_hooks/` directory next to `pb_data`
can never be loaded.

## API

| method | path | purpose |
|---|---|---|
| GET | `/api/survey/editions` | editions and their status |
| GET | `/api/survey/schema/{edition}` | the questions, for rendering the form |
| POST | `/api/survey/submit` | validate and store one response |
| POST | `/api/survey/notify` | idempotent future-edition notification signup (honeypot + rate limited 15/hour) |
| GET | `/api/results/editions` | published immutable edition summaries (`[]` when none exist) |
| GET | `/api/results/{edition}` | edition `manifest` + `report` (optional `?version=v1`) |
| GET | `/data/{edition}/{version}/{file}` | allowlisted open-data download (`latest` cached 5m + `Content-Location`; `vN` immutable 1y) |
| GET | `/{edition}/report.md` | latest release's markdown report |
| GET | `/{edition}/_assets/{path}` | immutable frozen snapshot assets from `reports/{edition}/site/_assets/` (`404` when absent) |
| GET | `/llms.txt` | plain-text site and published-edition index |
| GET | `/sitemap.xml` | XML sitemap for `/`, `/editions`, and published editions |

Submit payload — keyed by question key, so a frontend built from the schema
needs no mapping layer:

```jsonc
{
  "edition": "2026",
  "source": "web",
  "hp": "",                                             // honeypot; see below
  "answers": {
    "consent": true,                                    // boolean
    "experience_years": "3_5",                          // single_choice
    "languages": ["javascript", "typescript"],          // multi_choice
    "frontend_frameworks": { "react": "use_again" },    // matrix: row -> column
    "job_satisfaction": 4,                              // scale
    "biggest_challenge": "…",                           // text
    "report_email": "someone@example.com"               // email -> subscribers
  }
}
```

Validation rejects the whole submission (nothing is written) and returns a
per-question reason:

```jsonc
{
  "status": 400,
  "message": "The submission did not validate.",
  "data": {
    "experience_years": { "code": "validation_required",       "message": "Required." },
    "languages":        { "code": "validation_unknown_option", "message": "Unknown option(s): cobol." }
  }
}
```

Conditional questions may be left blank like any other, but answering one that
does not apply is rejected as `validation_not_applicable` — `pwa_features` is
only askable when `pwa_built` is `yes`.

Only `consent` and `heard_about` are required. `consent` is enforced by its
`role` rather than by the `required` flag, so a stray schema edit cannot let an
unconsented response through.

## Abuse controls

Two, in `pb_migrations/1786147200_rate_limit_submissions.js` and
`backend/survey/routes.go`.

**Rate limiting**, 30 submits per hour per IP. The number is loose on purpose:
carrier CGNAT and a single meetup's wifi put many genuine respondents behind one
address, and blocking them is invisible and biased towards exactly the people
the survey wants. Counters live in memory and no address is written, so this
does not weaken the anonymity rules above.

It only works with `trustedProxy.headers`, which the same migration sets to
`CF-Connecting-IP`. Without it every request carries Cloudflare's address, one
bucket holds all traffic, and 30/hour throttles the whole survey. Traffic
reaching the origin directly, bypassing Cloudflare, has no such header and
falls back to the connecting address, so that hostname is one shared bucket.
Keep direct origin hostnames out of circulation.

Three PocketBase behaviours are worth knowing before changing the rules:

- **One rule applies per request**, the first that matches, so a burst window
  and an hourly window cannot both cover a path.
- **Only labels ending in `/` are prefix rules**, and they are tried in list
  order rather than by specificity. Exact labels are matched first regardless of
  position, which is why the submit rule carries no trailing slash.
- **Superusers skip the limiter entirely.** Testing from a browser logged into
  `/_/` shows no limiting and reads as broken config.

**A honeypot**, sent as `hp` beside `answers`. Anything non-empty is rejected
with a 400 before the edition is even loaded, and logged without request data.
It is not a schema question, because a schema question would be rendered,
counted towards progress and stored. The field is off-screen, `aria-hidden` and
out of the tab order, so a respondent cannot fill it by hand, by keyboard or by
screen reader.

Neither stops a determined actor, and duplicate detection is not available at
all: any per-person token is an identifier. Detection at analysis time is the
control that survives — `responses.created` makes an arrival burst visible, but
only before `tools/export.mjs` strips the timestamps.

## Running it

```bash
# from the repository root — the image builds the frontend too
docker build -f backend/Dockerfile -t sodw .
docker run -p 8090:8090 -v sodw_data:/pb/pb_data sodw
```

The image embeds the built frontend into `/pb/sodw`, so the API, SSR pages, and
client assets share one origin. See the root README for the full deploy notes.

Locally without Docker, from the repository root:

```bash
go run ./cmd/sodw serve --dev   # migrations apply automatically on first boot
```

To export a standalone static archive of results pages, open-data files,
`llms.txt`, and `sitemap.xml` without starting PocketBase:

```bash
go run ./cmd/sodw prerender --out ./dist-static \
  --origin https://state.webdavao.org \
  --schema-dir backend/schema \
  --reports-dir reports \
  --public-dir frontend/dist
```

To freeze a single edition into a self-contained snapshot at
`reports/<year>/site/` (rewriting copied static assets to `/<year>/_assets/...`):

```bash
go run ./cmd/sodw prerender --edition 2026 \
  --origin https://state.webdavao.org \
  --schema-dir backend/schema \
  --reports-dir reports \
  --public-dir frontend/dist
```

Create the first superuser at `http://127.0.0.1:8090/_/`.

The image runs as a non-root user; only `/pb/pb_data` is writable. It does not
register `migratecmd` (so automigration file generation is off), because
collections are owned by the files in `pb_migrations/`, which are baked into
the image. **Change collections in git, not in the Dashboard** — Dashboard
edits cannot write their migration file back.

## Opening the survey

`schema/2026.json` ships with `"status": "draft"`. Submissions are refused until
it is `"open"`, and refused again once it is `"closed"`. Flip it and redeploy.

## Adding an edition

1. Copy `schema/2026.json` to `schema/2027.json`.
2. Set `edition`, `version`, and `status: "draft"`.
3. Edit the questions. **Keep the key wherever the question still means the same
   thing** — that is the entire basis for year-over-year comparison.
4. Redeploy. No migration, no code change.

Both editions are then served side by side, and every answer already carries its
`edition`.

Schema files are read from disk on every request, so an edit is live without a
restart, including on an edition that is already open. `schema_hash` records
that it happened; the freeze rule in `README.md` covers when it is a good idea.

## Before launch

- **The consent-section banner image needs rehosting.** It pointed at Fillout's
  CDN, which is going away with the account, so the dead URL was removed from the
  schema rather than left to 404 in every respondent's browser. The frontend
  still renders `sections[].image` when present (and hides it if it fails to
  load), so re-adding the field once the asset is rehosted is all it takes.

## Not built yet

- **Aggregate/results endpoint.** Reads are superuser-only today, so the report
  is generated from `tools/export.mjs`. A public read-only endpoint over
  pre-aggregated counts would be the next step, and should serve counts only —
  never raw rows, which are re-identifiable in combination. The small-cell rule
  in `tools/lib/aggregate.mjs` is what it would need to enforce.
- **A burst check over `responses.created`**, run before an export destroys the
  timestamps. Rate limiting and the honeypot are speed bumps; on an anonymous
  open endpoint, detection after the fact is what actually holds.
