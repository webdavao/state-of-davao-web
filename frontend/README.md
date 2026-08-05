# Frontend

The survey itself. React + Vite + TanStack Router + TanStack Query + shadcn/ui.

```
src/
  lib/survey-schema.ts   types mirroring backend/schema/<edition>.json
  lib/pocketbase.ts      the PocketBase client and the three API calls
  lib/answers.ts         visibility + validation, mirroring the server
  hooks/use-survey.ts    React Query hooks
  components/survey/     the form: step orchestration and field renderers
  routes/                file-based routes
```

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
notice instead of the form. Flip `backend/schema/2025.json` to `"open"` to fill
it in locally.

| variable | default | purpose |
|---|---|---|
| `VITE_POCKETBASE_URL` | same origin | set only if the backend is hosted separately |
| `VITE_SURVEY_EDITION` | `2025` | which edition this build collects |

## Deploying

`npm run build` emits `dist/`. Copying it to `backend/pb_public/` lets
PocketBase serve the app and the API from one origin, which is why
`VITE_POCKETBASE_URL` defaults to empty.

## Three things worth knowing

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
