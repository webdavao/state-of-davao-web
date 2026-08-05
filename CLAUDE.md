# State of Davao Web

Survey and report for the Davao web development community. Migrating off Fillout
onto a self-hosted PocketBase backend.

```
backend/                  PocketBase: Dockerfile, migrations, hooks, schema
backend/schema/2025.json  the survey definition — hand-authored, hand-edited
frontend/                 React + Vite + TanStack Router/Query + shadcn/ui
```

The Fillout extract and its extraction script have been deleted; the form was
migrated and Fillout is no longer a source of anything.

## Ground rules

**Questions live in files, never in the database.** `backend/schema/<edition>.json`
is the source of truth for what gets asked. The database stores only answers,
keyed by the stable `key` values from those files. This is what lets a later
edition reword or replace questions without a migration.

**A key means a question.** Keep a `key` when the meaning is unchanged, even if
the wording changed. Mint a new one when the meaning changed, even if the wording
did not. Analysis groups by key, so reusing a key across two different questions
silently merges them.

**Anonymity is a promise made in the consent copy.** `responses` holds no IP,
user agent, or account. Report emails live in `report_subscribers`, which has no
relation to `responses` on purpose. Do not add anything that could re-identify a
respondent, and do not join those two collections.

The same rule governs analytics. Events may carry survey structure — section
keys, question keys, counts, durations — and never answer content. The event
union in `frontend/src/lib/analytics/events.ts` is closed for that reason, and
`track()` drops any string param that is not a short identifier (throwing in
dev). Firebase itself still receives an IP and sets a client id; the trade-off
is written up in `frontend/README.md`.

**The schema is hand-authored.** Nothing generates `backend/schema/*.json`, so
edit it directly and keep it readable. Prose fields (`description`, `note`,
`help`, `lead.body`, `closing.body`) are markdown. The two special questions are
marked with `role` (`consent`, `report_email`) rather than by hard-coded key, so
adding or renaming questions never means touching the hook code.

**The frontend renders whatever the schema says.** It hard-codes no questions —
it fetches `/api/survey/schema/<edition>` and dispatches on question type. Adding
a question is a backend edit. Adding a question *type* means a new component in
`frontend/src/components/survey/fields/`, an entry in that directory's registry,
and the matching rule in both validators; the registry is a total record over
`QuestionType`, so a missing entry is a build error.

**Validation lives in two places by design.** `frontend/src/lib/answers.ts`
mirrors `backend/pb_hooks/lib/survey.js` so problems surface on the step where
they were made; the server remains the authority. Change a rule in one and you
must change it in the other.

## PocketBase JSVM: the gotchas

Version pinned in `backend/Dockerfile` (`PB_VERSION`). These bit during the
initial build and are easy to rediscover the hard way.

### Handlers cannot close over module scope

**The big one.** Every route handler runs in its own isolated JS runtime.
Anything declared at the top of a `.pb.js` file is invisible inside the handler,
and it fails at *request* time with `ReferenceError: x is not defined`, not at
boot — so a broken deploy looks healthy until someone hits the route.

```js
// BROKEN — helper() is not defined when the handler runs
function helper() { /* … */ }
routerAdd('GET', '/x', (e) => e.json(200, helper()))

// CORRECT — require() inside the handler
routerAdd('GET', '/x', (e) => {
  const lib = require(`${__hooks}/lib/survey.js`)
  return e.json(200, lib.helper())
})
```

That is why all real logic sits in `pb_hooks/lib/survey.js` and the `.pb.js` file
only registers routes. Globals (`$app`, `$os`, `__hooks`, `toString`, the error
constructors) *are* available inside handlers — only lexical scope is lost.
`require()` caches per runtime, so this is cheap.

### Error detail must be a `ValidationError`

Values in a `BadRequestError` data payload are rewritten to a generic
`"Invalid value."` unless they are `ValidationError` instances. Plain strings and
plain `{code, message}` objects both get mangled:

```js
throw new BadRequestError('m', { f: 'required' })                      // -> "Invalid value."
throw new BadRequestError('m', { f: { code: 'c', message: 'required' } }) // -> mangled
throw new BadRequestError('m', { f: new ValidationError('c', 'required') }) // -> survives
```

PocketBase also capitalises the message and appends a period, so assert on
`code`, not on the message text.

### Other sharp edges

- **`findFirstRecordByFilter` throws when nothing matches** — it does not return
  null. Wrap it in try/catch.
- **Reading files:** `toString($os.readFile(path))`. `require()` also parses JSON
  and caches it. `__hooks` is the absolute path to the hooks directory.
- **No automatic `created`/`updated`.** Since v0.23 the only implicit field is
  `id`; add `{ type: 'autodate', name: 'created', onCreate: true }` yourself.
- **Collection API is the post-v0.23 shape:** `new Collection({ type, name, fields, indexes })`
  then `app.save(collection)`. Indexes are raw `CREATE INDEX` SQL strings.
- **Migrations apply automatically on `serve`** — no separate `migrate up` step
  in the container.
- **Relations need `collectionId`**, so create the parent collection first and
  look it up: `app.findCollectionByNameOrId('responses').id`.

**Storybook is the fast path for component work.** `npm run storybook` in
`frontend/`. Stories sit beside their components, use fixtures from
`src/components/survey/__fixtures__/`, and need no backend — `SurveyForm`'s
stories stub `fetch`. Prefer adding a story over walking the form to reach a
state.

## Frontend gotchas

- **shadcn's `Label` is `flex items-center gap-2`.** Two children become two flex
  items, so a trailing required-asterisk gets pushed to the far end of a wrapped
  label. Wrap title and asterisk in one `<span>`.
- **`src/routeTree.gen.ts` is generated by the Vite plugin but must be
  committed** — `npm run build` runs `tsc -b` first, which needs the file to
  already exist.
- **TypeScript 6 rejects `baseUrl`.** Use `paths` alone; it resolves relative to
  the tsconfig.
- **Native form controls need `color-scheme`.** The matrix uses real
  `<input type="radio">`; without `color-scheme` on `:root`/`.dark` they render
  light-on-dark and an unselected radio reads as filled.

## Testing the backend

There is no test runner wired up yet. To exercise it by hand, run PocketBase
against a copy of `backend/` with the edition's `status` flipped to `"open"`,
then POST to `/api/survey/submit`. Assert on the error `code` values.

Watch out when scripting this: `pkill -f <pattern>` matches the shell running the
command too, if the pattern appears anywhere in it. Kill by PID instead.
