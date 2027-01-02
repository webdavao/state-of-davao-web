# Tests

Playwright suites covering the API, the survey app, and Storybook. Pure
validation logic is unit-tested with Vitest in `frontend/` instead — see below.

```
tests/
  playwright.config.ts            API + SSR + e2e; builds and boots cmd/sodw
  playwright.storybook.config.ts  Storybook only, no backend
  lib/backend.ts                  paths, sodw build helper, database access
  lib/survey.ts                   helpers for driving the form
  api.spec.ts                     the submit endpoint
  survey.spec.ts                  the landing page, then fill it in and submit
  minimal.spec.ts                 skip everything the survey lets you skip
  resume.spec.ts                  the draft: offered, restored, discarded
  writein.spec.ts                 "Other" answers and exact-N selection
  analytics.spec.ts               the funnel, and that no answer leaks into it
  serving.spec.ts                 SSR HTML, canonicals, 404s, hydration, frozen snapshots, no-JS, noindex headers
  storybook.spec.ts               every story renders
```

## Running

```bash
npm install
npm test                # API + SSR + e2e against compiled sodw binary
npm run test:storybook  # Storybook
npm run report          # last HTML report
```

Nothing needs to be running first. Playwright rebuilds `frontend/` when
`frontend/dist/server/ssr/pbssr-manifest.json` is missing, older than
`frontend/` sources, or `SODW_REBUILD=1`, compiles `./cmd/sodw` into
`.work/bin/sodw`, runs the single Go/PBSSR binary, and stops it afterwards.

| variable | purpose |
|---|---|
| `CHROMIUM_PATH` | use a preinstalled browser instead of Playwright's own |
| `TEST_BACKEND_PORT` / `TEST_STORYBOOK_PORT` | move off 8390 / 6390 |
| `TEST_EDITION` | which edition to exercise; defaults to 2026 |
| `SODW_REBUILD` | set to `1` to force rebuilding `frontend/dist` before compiling `sodw` |
| `SODW_SKIP_BUILD` | set to `1` to reuse the existing `.work/bin/sodw` without running `npm` or `go` |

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
that `backend/survey/validate.go` has to match — optionality, consent
enforced by role, selection bounds, write-in handling, visibility, and pruning.
They need no browser and finish in well under a second, which is the point:
those rules change often enough to want a fast loop.

`draft.test.ts`, `progress.test.ts` and `question-groups.test.ts` cover the
presentation logic the same way. `lib/draft.ts` takes its storage as a
parameter so these stay pure units under the `node` environment the rest of the
suite runs in.

## Four things that will bite

**Do not use `count()` to decide whether a question is present** without
waiting first. The schema is fetched after page load, and `count()` does not
auto-wait, so a fill loop written that way silently skips every question and
fails several steps later somewhere unrelated. `gotoSurvey()` waits for the
first question before returning.

**`advance()` waits for the step counter to move**, not for a fixed delay. A
step blocked by validation then fails at the step that blocked it rather than at
the end of the run.

**A draft outlives a navigation within the same context.** Filling part of the
form then calling `gotoSurvey()` again lands on the resume prompt, not on the
form, and the failure looks like the page never rendered. Playwright gives each
*test* a fresh context, so this only bites when one test opens the survey twice
— clear it with `page.evaluate(() => localStorage.clear())` first.

**Assert on the inline error, not on its text.** A failed step now prints every
problem twice: once in the summary at the top and once under its question.
`questionError(page, key)` scopes to the inline one; `errorSummary(page)` gets
the summary.
