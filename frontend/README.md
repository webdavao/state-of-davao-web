# Frontend

The survey itself. React + Vite + TanStack Router + TanStack Query + shadcn/ui.

```
src/
  lib/survey-schema.ts              types mirroring backend/schema/<edition>.json
  lib/pocketbase.ts                 the PocketBase client and the three API calls
  lib/answers.ts                    visibility + validation, mirroring the server
  lib/survey-resolver.ts            schema -> react-hook-form resolver
  hooks/use-survey.ts               React Query hooks
  components/survey/
    survey-form.tsx                 steps, progress, submit
    question-renderer.tsx           shared chrome + dispatch on question type
    fields/index.ts                 type -> component registry
    fields/<type>-field.tsx         one control per question type
  routes/                           file-based routes
```

## Adding a question type

`QuestionRenderer` renders what every question shares — the `lead` block, label,
required asterisk, help text, error and the `aria-describedby` wiring — then
looks the question's type up in `fields/index.ts` and renders that control. A
field component only implements the input.

To add a type:

1. Add it to `QUESTION_TYPES` in `lib/survey-schema.ts`.
2. Write `fields/<type>-field.tsx` taking `FieldProps`.
3. Register it in `fields/index.ts`.
4. Add a case to `validateQuestion` in `lib/answers.ts`, and the matching rule
   to `backend/pb_hooks/lib/survey.js`.

Step 3 is not optional in practice: the registry is typed as a total record over
`QuestionType`, so skipping it fails the build rather than shipping a question
that silently renders nothing.

Set `ownLabel: true` on a registry entry when the control renders the question
title itself — the consent checkbox wants its text beside the box, not above it.

Types the build does not recognise still render: the schema is data fetched at
runtime, so a backend deployed ahead of this app can name a type that does not
exist here. Those questions show a short message instead of the control, the rest
of the step keeps working, and client validation defers to the server rather than
trapping the respondent on a question they cannot answer.

## Schema-driven, not hard-coded

Nothing here knows the questions. The app fetches
`/api/survey/schema/<edition>` and renders whatever comes back: one step per
section, a renderer per question type, `lead` blocks as sub-headings, markdown
for prose. Adding or reordering questions is a backend schema edit — no change
here.

Answers are held as `{ [questionKey]: value }`, which is exactly the submit
payload, so there is no mapping layer between form state and the API.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
```

`/api` is proxied to `http://127.0.0.1:8090` in dev, so run the backend
alongside it and the app stays same-origin — no CORS setup.

The backend ships with `"status": "draft"`, which renders a "not open yet"
notice instead of the form. Flip `backend/schema/2026.json` to `"open"` to fill
it in locally.

| variable | default | purpose |
|---|---|---|
| `VITE_POCKETBASE_URL` | same origin | set only if the backend is hosted separately |
| `VITE_SURVEY_EDITION` | `2026` | which edition this build collects |
| `VITE_FIREBASE_*` | unset | Firebase Analytics; see below. Unset means no analytics at all |

## Analytics

Firebase Analytics, behind a provider interface in `src/lib/analytics/`.

```
lib/analytics/events.ts             the closed set of events and their shapes
lib/analytics/index.ts              track(), init, the answer-content guard
lib/analytics/firebase-provider.ts  the adapter, dynamically imported
hooks/use-analytics.ts              useAnalytics(), useTrackOnce()
```

Disabled unless `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID` and
`VITE_FIREBASE_MEASUREMENT_ID` are all set, so tests, Storybook and local dev
make no third-party calls and there is nothing to opt out of. Firebase is
imported dynamically, so it stays out of the bundle of a build that never
configures it. `navigator.doNotTrack` is honoured.

### What may be measured

The events are a closed union in `events.ts`: how far people get
(`step_viewed`, `step_completed`), where they stall
(`step_validation_failed`), and whether submission worked
(`survey_submitted`, `survey_submit_failed`). Payloads carry survey
*structure* — section keys, question keys, counts, durations. **Never answer
content.**

There is no free-form params bag, so adding a field means editing the union.
On top of that, `track()` rejects any string param that is not a short
identifier (`/^[A-Za-z0-9_.:-]{1,64}$/`): answers are prose, so they have
spaces and length. In development that throws with the offending field named;
in production the event is dropped rather than sent.

`Survey/SurveyForm` in Storybook lists the events each interaction produces, so
you can see what a change to the funnel actually emits.

### The anonymity trade-off

The consent copy tells respondents the survey is *"100% anonymous"* and that no
personal identifiers "like your name or IP address" are collected. That remains
true of the response records — `responses` has no PII, and the report email
lives in an unrelated collection. Enabling Firebase does not change any of
that, but it does mean:

- Google receives the visitor's **IP address** and sets a **persistent
  pseudonymous client id**, neither of which the survey backend ever sees.
- Analytics events and response rows are both timestamped. Nobody can join them
  through this app, but somebody holding **both** datasets could line up a
  submission with a session by time. That is the one real re-identification
  path analytics introduces, and no amount of care in the event payloads closes
  it.

If that reads as inconsistent with the promise made in the consent copy, the
options are to say so in that copy, or to use a provider that stores no IP and
sets no client id (Plausible and Umami are the usual choices, and both fit
behind the same `AnalyticsProvider` interface — only
`firebase-provider.ts` would change).

## Tests

```bash
npm test          # Vitest, the validation core
npm run test:watch
```

`src/lib/answers.test.ts` and `src/lib/survey-resolver.test.ts` cover the rules
the backend has to mirror. Node environment, no browser, sub-second — the loop
is meant to be fast enough to leave running.

End-to-end and Storybook coverage lives in `tests/` under Playwright.

## Storybook

```bash
npm run storybook          # http://localhost:6006
npm run build-storybook
```

For working on a control without walking the form to reach it — and with no
backend running at all. Stories live next to their components; the sample
questions they use are in `src/components/survey/__fixtures__/`.

`Survey/QuestionRenderer` has a story per question type, each rendered in the
chrome it really ships with, plus the states that are otherwise awkward to
reach: a forced error, a title long enough to wrap, and a question type the
build has no renderer for. Every story reports the answer **exactly as it would
be submitted** and the validator's live verdict, so a control that looks right
but emits the wrong shape shows up immediately.

`Survey/SurveyForm` runs the whole stepper against a stubbed `fetch`, so submit,
the closing card, a server rejection routed back to the step that owns it, and a
transport failure are all reachable without PocketBase. Switch between them with
the `outcome` control.

The toolbar has a light/dark toggle. Dark is not reachable in the app yet —
nothing sets the `dark` class — so treat it as a preview of where the theme is
going rather than a supported mode.

Vite config is inherited from `vite.config.ts`, so the `@` alias and Tailwind
work the same in both.

## Deploying

```bash
npm run build:pb    # build, then copy dist/ into backend/pb_public/
```

PocketBase serves `pb_public` at `/`, putting the app and the API on one origin
— which is why `VITE_POCKETBASE_URL` defaults to empty. The copy wipes the
target first: asset filenames are hashed, so a stale file would never be
overwritten and would go on being served.

For a real deploy, `docker build -f backend/Dockerfile -t sodw .` from the
repository root does this as part of the image build.

## Three things worth knowing

## Form state and validation

`SurveyForm` runs on react-hook-form. One `useForm` covers the whole survey —
answers have to survive going Back, and the final payload is the union of every
step — with each question rendered through a `Controller`.

The resolver is **generated from the schema** rather than written by hand:

```ts
const form = useForm<Answers>({
  defaultValues: emptyAnswers(schema),
  resolver: createSectionResolver(section),
})
```

`lib/survey-resolver.ts` walks the section's questions and delegates each one to
`validateQuestion`. There is no static shape to declare — the schema arrives at
runtime, so a hand-written validation schema would need regenerating for every
edition anyway. Deriving it from the same schema the form renders means the two
cannot disagree about what exists, and a question added to the JSON is validated
without touching any component.

It is scoped to the current section on purpose: validating the whole survey
would surface problems on steps the respondent has not reached. `createSurveyResolver`
covers everything at once if that is ever wanted.

Server rejections go through `form.setError`, so they land in the same place as
client errors and the form jumps to the section that owns the first one.

**No Zod.** A generated Zod schema would be a third expression of rules that
already exist in `lib/answers.ts` and `backend/pb_hooks/lib/survey.js`, and
almost all of ours are cross-field — visibility, write-in text, exact-N
selection — which in Zod means `superRefine` doing the same imperative work.
Adding it would grow the surface that has to stay in sync, not shrink it. The
resolver API is what react-hook-form actually needs; Zod is optional.

**Validation is duplicated on purpose.** `lib/answers.ts` mirrors
`backend/pb_hooks/lib/survey.js` so a respondent sees a problem on the step
where they made it, rather than after pressing Submit on the last one. The
server is still the authority — if it rejects a submission, the form maps the
per-question errors back to the step that owns them and jumps there. Change a
validation rule in one place and you must change it in the other.

**Hidden answers are pruned before submit.** Answer "Have you built a PWA?" with
yes, fill in the follow-up, then switch to no, and the follow-up answer is
dropped by `pruneHidden` — the server rejects answers to questions it did not
ask (`validation_not_applicable`).

**`src/routeTree.gen.ts` is generated but committed.** `tsc -b` runs before
`vite build`, and the Vite plugin is what writes that file, so a fresh clone
without it fails to typecheck.
