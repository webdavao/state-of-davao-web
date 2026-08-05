# Tests

Playwright suites covering the API, the survey app, and Storybook. Pure
validation logic is unit-tested with Vitest in `frontend/` instead — see below.

```
tests/
  playwright.config.ts            API + end-to-end; boots PocketBase and Vite
  playwright.storybook.config.ts  Storybook only, no backend
  lib/backend.ts                  paths, PocketBase download, database access
  lib/survey.ts                   helpers for driving the form
  api.spec.ts                     the submit endpoint
  survey.spec.ts                  fill it in, submit, check what was stored
  minimal.spec.ts                 skip everything the survey lets you skip
  writein.spec.ts                 "Other" answers and exact-N selection
  analytics.spec.ts               the funnel, and that no answer leaks into it
  storybook.spec.ts               every story renders
```

## Running

```bash
npm install
npm test                # API + e2e
npm run test:storybook  # Storybook
npm run report          # last HTML report
```

Nothing needs to be running first. Playwright starts PocketBase and Vite itself
and stops them afterwards. On the first run it downloads the PocketBase version
pinned in `backend/Dockerfile`, so the tests exercise the binary that actually
ships, and caches it under `.work/`.

| variable | purpose |
|---|---|
| `CHROMIUM_PATH` | use a preinstalled browser instead of Playwright's own |
| `TEST_BACKEND_PORT` / `TEST_FRONTEND_PORT` / `TEST_STORYBOOK_PORT` | move off 8390 / 5390 / 6390 |
| `TEST_EDITION` | which edition to exercise; defaults to 2026 |

The suites run against a **copy** of `backend/` with the edition forced to
`"open"`, so the real schema keeps whatever status the repo has it in, and every
run starts from an empty database.

## Unit tests

`frontend/` runs Vitest over the validation core:

```bash
cd ../frontend
npm test          # once
npm run test:watch
```

`src/lib/answers.test.ts` and `src/lib/survey-resolver.test.ts` pin the rules
that `backend/pb_hooks/lib/survey.js` has to match — optionality, consent
enforced by role, selection bounds, write-in handling, visibility, and pruning.
They need no browser and finish in well under a second, which is the point:
those rules change often enough to want a fast loop.

## Two things that will bite

**Do not use `count()` to decide whether a question is present** without
waiting first. The schema is fetched after page load, and `count()` does not
auto-wait, so a fill loop written that way silently skips every question and
fails several steps later somewhere unrelated. `gotoSurvey()` waits for the
first question before returning.

**`advance()` waits for the step counter to move**, not for a fixed delay. A
step blocked by validation then fails at the step that blocked it rather than at
the end of the run.
