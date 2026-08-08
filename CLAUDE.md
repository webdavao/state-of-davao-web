# State of Davao Web

Survey and report for the Davao web development community. Migrating off Fillout
onto a self-hosted PocketBase backend.

```
backend/                  PocketBase: Dockerfile, migrations, hooks, schema
backend/schema/2026.json  the survey definition — hand-authored, hand-edited
frontend/                 React + Vite + TanStack Router/Query + shadcn/ui
tools/                    export.mjs — the only way data leaves the database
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

**The revision a response saw is derived, never typed.** `version` in the schema
file is a human label and gets forgotten: 2026 ran one `version` across edits
that added a question and retired an option key. Every response stores
`schema_hash` instead, and `schema_snapshots` archives the instrument behind each
hash the first time it is answered. That collection is an audit copy, not a
source of truth — nothing reads it to render or validate, and the questions
still live only in the files. Without it a blank answer cannot be told apart
from a question that did not exist yet, which is not recoverable after the fact.

**Anonymity is a promise made in the consent copy.** `responses` holds no IP,
user agent, or account. Report emails live in `report_subscribers`, which has no
relation to `responses` on purpose. Do not add anything that could re-identify a
respondent, and do not join those two collections.

**Having no relation is not what makes them unjoinable.** One request creates
both rows, so anything recording *when* or *in what order* rebuilds the link
without a foreign key. That is why `report_subscribers` carries no timestamp and
is written outside the response transaction, and why the request log stores no
IP. Do not add a timestamp or a sequence number back to that collection.

**Row order in `report_subscribers` is response order**, which no schema change
hides. The rule that covers it is about exports rather than code: the raw
database is never published, and no extract handed to anyone includes that
collection. `backend/README.md` says why.

**Unjoinable from the address list is not the same as unidentifiable.** Those
rules stop a respondent's answers reaching their *address*. They do nothing
about the combination of their answers reaching their *person*, and
`age_range` × `gender_identity` × `primary_role` × `industry` × `company_size`
is one person in a community this size, with a salary band on the same row. So
**nothing leaves the database except through `tools/export.mjs`**: it drops
timestamps, randomises row order, detaches open text from anything publishable,
enforces k-anonymity, and refuses to write a record-level table into `public/`
that does not pass. A hand-written `SELECT` piped to CSV defeats every one of
those, and `cp pb_data/data.db` also hands over the mailing list, which lives
in the same file. Aggregate counts are the default deliverable; a record-level
table from a survey this size usually cannot be published at all.

**Consent is enforced by `role`, not by the `required` flag.** Now that almost
every question is optional, a stray edit to `required` must not be able to let
an unconsented response through. `role: "consent"` is rejected when blank
regardless of the flag, in both validators.

The same rule governs analytics. Events may carry survey structure — section
keys, question keys, counts, durations — and never answer content. The event
union in `frontend/src/lib/analytics/events.ts` is closed for that reason, and
`track()` drops any string param that is not a short identifier (throwing in
dev). Firebase itself still receives an IP and sets a client id; the trade-off
is written up in `frontend/README.md`.

**The honeypot is not a question, and must never become one.** It travels as
`hp` beside `answers`, because anything in the schema is rendered, counted
towards progress and stored as an answer. Rate limiting is its other half:
both are in `backend/README.md`, along with the PocketBase rule-matching traps
and why the limiter is useless without `trustedProxy.headers`.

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

**A `lead` opens a group, not just a heading.** `groupByLead` folds a section at
every `lead` and `QuestionGroup` renders each run as its own card, which is what
lets a thirteen-question step read as three short ones. The consequence is that
a partly-marked section files its unmarked questions under whichever heading
came last — so if a section changes topic, give the new topic a `lead`.

**Validation lives in two places by design.** `frontend/src/lib/answers.ts`
mirrors `backend/pb_hooks/lib/survey.js` so problems surface on the step where
they were made; the server remains the authority. Change a rule in one and you
must change it in the other — and only those two. `lib/survey-resolver.ts`
generates the react-hook-form resolver from the schema by delegating to
`validateQuestion`; it holds no rules of its own, and it should stay that way.

**`showWhen` is asymmetric on an unanswered gate, deliberately.** `equals`
hides, because nothing has matched yet; `notEquals` shows, because nothing has
ruled it out. Gate an add-on branch with `equals` (`ai_used`). Use `notEquals`
to withdraw a question from the few people it cannot apply to
(`job_satisfaction`, from anyone who said they are not employed) — with
`equals` you would also withdraw it from everyone who skipped the gate, and
`employment_status` is optional like almost everything else.

**Write-in keys use `__`, not `.`** — `languages__other`. react-hook-form reads
a dot as a nested path, and `languages.other` written onto an array answer is
silently dropped.

## Comments

Comment the surprising, not the visible. A comment earns its place when it
records something the code cannot: a constraint from outside the file, a trap
that will otherwise be rediscovered the expensive way, or why the obvious
simpler version does not work. Anything else is noise, and noise goes stale
without anyone noticing.

- **Do not restate the code.** `// clear the draft` above `clearDraft()` is the
  same fact twice, and only one copy gets updated.
- **Do not narrate the design.** Rationale that governs more than one file
  belongs in this file or a README, once. At a call site it is a paragraph
  nobody reads and everybody has to scroll past.
- **One line is usually enough.** A four-line preamble over a six-line function
  normally means the function or its name is wrong.
- **Keep the ones that cost debugging time.** Every entry in the gotchas
  sections below is worth a short comment at the site as well.
- **Docblocks are for the non-obvious contract** — what a caller must know and
  cannot see from the signature. A `/** Renders a button. */` on `Button` is not
  documentation.

This is a rule for new and edited code. Do not sweep the existing tree for it.

## Writing survey questions

The schema is an instrument, not a form. These rules come from survey
methodology and from what State of JS and the Stack Overflow survey learned the
expensive way; apply them to every question added or reworded.

**Voice**

- **Two registers, and the line between them is measurement.** Question stems,
  `help`, option labels and section titles are the instrument. They stay plain
  and neutral, because enthusiasm in a stem is priming and a respondent cannot
  answer around it: an exclamation mark there reads as pressure. Everything
  wrapping the instrument is not measurement but invitation and thanks, and it
  should sound like the people running it. That means `frontend/src/content/
  site.ts`, the landing page, the closing block and the share text. Warmth costs
  nothing there and is the whole difference between a form and an invitation
  from your own community, so an exclamation mark is allowed where it is real.
  Bisaya and the Davao register belong in this half, and belong up front where
  people decide whether to start, not saved for the closing card once they
  already have. A single "Daghang salamat." at the end is not warmth, it is a
  garnish on something otherwise flat.
- **Sentence case throughout, and no self-praise in either register.** No Title
  Case, no authoring scaffolding leaking into titles (`About You (The "Who")`).
  A section called "Your Privacy is Our Priority" reads as *less* trustworthy
  than one called "Privacy and consent": insisting on your own good faith is a
  claim, and a flat statement of fact is not. This is a separate axis from
  warmth and it holds on the landing page as firmly as in the schema. Being
  glad to see someone is warm; telling them how trustworthy you are is not.
  The single carve-out is webDavao describing itself (`CREDIT.about`): the
  credit block is the one place the organisers are the subject rather than the
  instrument, and pride in the community is not a claim a respondent is being
  asked to accept. That copy tracks webDavao's own public wording, from the
  Facebook page and the community docs, so it is followed rather than rewritten
  to house voice. The carve-out does not extend to anything adjacent that a
  respondent *is* asked to accept: the anonymity line sits immediately below it
  in the footer and keeps the flat register.
- **Do not explain why a section exists.** A preamble on every step is a screen
  of reading before the first question, and it is the author talking to
  themselves. Where a question genuinely needs justifying to be answered
  honestly (`monthly_salary_php`), that goes in its own `help`, once, short.
- **Helper text that restates the widget is noise.** "Check all that apply" over
  a checkbox list, "Please rate on a scale of 1 to 5" over a 1-5 scale, "This is
  an open-ended question" over a textarea. Same rule as the comments section
  above: say only what the control cannot.

**Wording**

- **One reference period, stated explicitly.** "In the past year" everywhere.
  Never "regularly", "typically", "often", or "significantly" — those mean
  weekly to one respondent and yearly to another, and the difference is
  invisible in the data.
- **One concept per question.** "Health and vibrancy" on a single scale is
  unanswerable for anyone who rates them differently. Split it or pick one.
  This hides well in option *labels* too: `work_arrangement` once offered
  "Fully Remote (company outside the Davao Region)", which quietly asked where
  you work *and* where your employer is, and so could not tell a Manila
  employer from a US one. Work location and `employer_location` are now
  separate questions.
- **Item-specific scales, never agree/disagree.** Agree/disagree formats invite
  acquiescence bias. The current instrument avoids them throughout — keep it
  that way.

**Response options**

- **Required is the exception.** Only `consent` and `heard_about` are required,
  and adding a third needs a reason. On a voluntary anonymous survey a
  mandatory question does not produce data — it produces an abandonment or a
  fabricated answer, and the fabrication is undetectable afterwards.
- **Optional is not unvalidated.** A skipped question is fine; a wrong option
  key is still rejected. Both validators enforce that, and the backend suite
  covers it.
- **Every non-trivial list needs an escape** — `allowOther` for a write-in, or a
  "none of these" option. A list with no way out produces a false answer, not a
  blank. `other` is a reserved option key: never define an option with it.
- **A write-in beats a static "Something else".** The static version records
  *that* someone is outside the list; the write-in records *what* they are,
  which is how the next edition's option list gets written.
- **Sensitive items get an explicit refusal** ("prefer not to say") *and* stay
  skippable. Income, age and gender identity are the sensitive ones here.
- **Do not add "don't know" to non-sensitive questions.** Research is
  consistent that no-opinion options invite satisficing without improving
  quality. Skippable is the goal; a "not sure" bucket is not.
- **Randomise unordered lists only.** Visually presented lists produce primacy
  bias, so shuffling helps — but shuffling an ordered scale (salary bands,
  experience, frequency) destroys the signal. `shuffle: true` on the question
  does it, `pin: true` holds an escape at the end, and on a matrix it reorders
  the rows and never the columns, which are themselves a scale. This is not
  cosmetic: `communities` and `heard_about` list the same seven organisations,
  and alphabetical order handed a systematic advantage to whichever sorts
  first, on the numbers organisers care most about.
- **Label every point of a rating scale, not just the ends.** `scale.labels`.
  With ends only, each respondent invents their own meaning for the middle, and
  the invention differs most for the respondents least like the author.

**Order**

- **Nothing primes the question after it.** Asking what is wrong with local
  events and then asking people to rate the community biases the rating
  downward. Put the summary judgement *before* its own diagnostics.
- **Demographics late, tech early.** Age and gender before any investment is
  the classic drop-off point.
- **Sections carrying the findings you care about should not be last.**
  Response quality degrades measurably through a long instrument.
- **Short sections early.** A progress bar that crawls at the start increases
  abandonment more than having no bar at all.

**Structure**

- **Grids straightline.** A required matrix is the highest-cost widget in the
  survey and the most likely to be answered by picking one column straight
  down. Keep them optional, keep them few, and check for non-differentiation
  before trusting the results.
- **Keep the recruitment-source question, and keep it first.** Self-selection,
  not drop-off, is the ceiling on what this survey can claim, and `heard_about`
  is the only way to detect the bias afterwards. It sat in the last section
  until 2026.2, which meant the one variable that diagnoses who the survey
  missed was answered only by people who did not break off — biased in the same
  direction as the bias it exists to measure. Nothing is written until submit,
  so a breakoff leaves no row at all; step one is the only place this answer is
  reliably obtained. The published report should still state the limitation.

**Anonymity is load-bearing for data quality, not only ethics.** Assurances of
anonymity measurably increase disclosure on sensitive items. Weakening the
promise weakens the salary data along with it.

**No em-dashes in respondent-facing sentences.** House style. Use a colon, a
comma or a full stop instead. It covers prose a respondent reads, in
`backend/schema/*.json` and `frontend/src/content/site.ts` alike. Option
labels are exempt, where a dash is a separator rather than punctuation
("Abroad — Europe"), and so are code comments.

**The survey is for the community first.** The case made to a respondent is
that the community gets to see itself clearly, and that the results are open
for anyone to use. Do not frame it as leverage in a salary negotiation, as a
pitch for the region, or as a complaint about Davao being absent from other
people's surveys.

**Do not put the organisers' reasons in respondent-facing copy.** Better topics
for events, more participants, planning further ahead: all real, all internal.
On the landing page they tell a respondent the data is for somebody else's
roadmap, which is the same problem as the salary-negotiation framing wearing a
friendlier face.

**Freeze wording once an edition opens.** Reword after responses exist and the
change is indistinguishable from real year-over-year movement. Keys preserve
*linkage* across editions; they cannot preserve *comparability*. Get the
instrument right while `status` is still `"draft"`, and pretest it with a few
people thinking aloud before flipping it to `"open"`.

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

## Frontend layout and flow

The presentation rules are as evidence-driven as the question rules, and for the
same reason: on a voluntary anonymous survey, who answers and how far they get
is the ceiling on what the report can claim.

- **`/` is the landing page, `/survey` is the form.** The stated length, the
  "almost everything is optional" line and the anonymity promise live on the
  landing page because that is where the decision to start is made — stated
  length measurably moves whether people begin (Crawford, Couper & Lamias 2001).
  Keep the length there in step with what the consent section says; two
  different numbers discredit both.
- **Section per step, scroll within it.** Scrolling beats paging on mobile
  (Mavletova & Couper 2014) and costs nothing on desktop (Peytchev et al. 2006).
  Do not turn this into one question per screen.
- **The progress rail is question-weighted, and shows no counts.**
  `stepProgress` gives each section a fixed share and fills the current one as
  questions are answered. A bar that jumps for a single checkbox and then
  freezes through thirteen questions is worse than none — constant indicators
  do not reduce drop-off, and only fast-to-slow ones do (Villar, Callegaro &
  Yang 2013). But it never prints how many are outstanding: progress feedback
  helps when it encourages and hurts when it quantifies what is left, and on an
  instrument where nearly everything is optional a count reads as a quota.
  Motion, not numbers.
- **The section list belongs on the landing page, not in the form.** It is
  read once, before committing, where knowing the shape of the thing helps.
  Repeating it under the rail on every step is an itinerary nobody re-reads.
- **A section is named once per step, by its `h1`.** The rail carries position
  only. Naming it in the bar as well prints the title twice a few pixels apart,
  and forces a long one to truncate in a place it cannot wrap.
- **Selection markers are the brand atom** — a circle crossed by a bar, the
  globe from the durian and the wordmark. Round for one-of, square for
  many-of; the motif never overrides that, because shape is how a respondent
  knows whether a second pick replaces the first.
- **Tap targets are 44px, floor 24px.** WCAG 2.2 SC 2.5.8 requires 24×24 CSS px
  at AA. A bare 16px radio in a table cell fails it, which is why the matrix
  makes the whole cell the label.
- **Drafts are offered, never restored silently.** See `lib/draft.ts`. Device
  only, discarded on a schema `version` change, cleared on submit.
- **Copy that is not a question lives in `frontend/src/content/site.ts`.** The
  schema stays a pure question definition; the landing and closing prose does
  not need a backend deploy.
- **Brand colour and type come from the tokens, never from a literal.** The
  palette, the two slots that are easy to misuse (`--brand`, `--banner`) and the
  `public/brand/` asset paths are in `frontend/README.md`. Fonts are
  self-hosted; a Google Fonts CDN request would carry the respondent's IP to a
  third party.
- **`index.css` carries no comments.** It is a list of values; anything worth
  saying about them goes in `frontend/README.md`.

## Frontend gotchas

- **The PocketBase base URL must be `"/"`, never `""`.** The SDK treats a base
  URL as origin-relative only when it starts with a slash; given `""` it appends
  `window.location.pathname`, so a call from `/survey` goes to `/survey/api/...`
  and the SPA fallback answers with `index.html`. It looks like "the edition is
  not open" and it only appears once a second route exists.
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

## Tests

```
frontend/  npm test              Vitest over the validation core, sub-second
tools/     npm test              node --test over the export and its safety checks
tests/     npm test              Playwright: API + end-to-end
tests/     npm run test:storybook
```

Playwright boots PocketBase and Vite itself, against a copy of `backend/` with
the edition forced to `"open"`, and downloads the version pinned in
`backend/Dockerfile` on first run. Nothing needs to be running first. See
`tests/README.md`.

Assert on error `code` values, never on messages — PocketBase capitalises the
message and appends a period.

Two traps worth knowing, both of which cost real debugging time here:

- **`count()` does not auto-wait.** The schema is fetched after page load, so a
  fill loop that uses `count()` to skip conditional questions will skip
  *everything* and fail several steps later somewhere unrelated. Wait for the
  first question first.
- **A stale server survives a killed run.** Playwright's `reuseExistingServer`
  is off for the API config for that reason; an orphan on the port serves an old
  module graph and the failure looks exactly like a code regression.
- **A draft survives a second `gotoSurvey()` in one test.** Opening the survey
  again after part-filling it lands on the resume prompt, and the failure reads
  as "the page never rendered". Contexts are per-test, so clear `localStorage`
  only when one test opens the form twice.
- **A failed step prints each problem twice** — in the summary and under the
  question. Use `questionError()` / `errorSummary()` from `tests/lib/survey.ts`
  rather than matching the message text, which is now ambiguous.
