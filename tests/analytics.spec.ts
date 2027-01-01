import { expect, test } from '@playwright/test'

import { completeSurvey, fetchSchema, gotoSurvey, questionError, watchErrors } from './lib/survey'
import type { Schema } from './lib/survey'

// A capturing provider is installed via window.__SOD_ANALYTICS_PROVIDER__
// before the production PBSSR bundle boots; events raised during load are
// queued until initAnalytics() attaches it and flushes them.
//
// Direct unit checks of track() throwing in dev and dropping in prod live in
// frontend/src/lib/analytics/index.test.ts.

const SECRET = 'zzsecretanswerzz'
const EMAIL = 'leak-canary@example.com'

interface Captured {
  name: string
  params: Record<string, unknown>
}

let schema: Schema

test.beforeAll(async () => {
  schema = await fetchSchema()
})

test('reports the funnel without leaking any answer', async ({ page }) => {
  const errors = watchErrors(page)

  await page.addInitScript(() => {
    const w = window as unknown as {
      __events: Captured[]
      __SOD_ANALYTICS_PROVIDER__: {
        track: (name: string, params: Record<string, unknown>) => void
      }
    }
    w.__events = []
    w.__SOD_ANALYTICS_PROVIDER__ = {
      track: (name: string, params: Record<string, unknown>) =>
        w.__events.push({ name, params }),
    }
  })

  await gotoSurvey(page, schema)
  await page.waitForFunction(
    () =>
      ((window as unknown as { __events?: Captured[] }).__events ?? []).some(
        (e) => e.name === 'survey_loaded',
      ),
    undefined,
    { timeout: 10_000 },
  )

  // Trip validation once so a failure event is captured too.
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(questionError(page, 'consent')).toHaveText('You must consent before continuing.')

  await completeSurvey(page, schema, { text: SECRET, email: EMAIL })
  await expect(page.getByText(schema.closing.title)).toBeVisible()

  const events = (await page.evaluate(
    () => (window as unknown as { __events: Captured[] }).__events,
  )) as Captured[]
  const names = events.map((e) => e.name)

  expect(names).toContain('survey_loaded')
  expect(names.filter((n) => n === 'step_completed')).toHaveLength(schema.sections.length)
  expect(new Set(events.filter((e) => e.name === 'step_viewed').map((e) => e.params.section)).size)
    .toBe(schema.sections.length)
  expect(names.filter((n) => n === 'survey_submitted')).toHaveLength(1)

  const failure = events.find((e) => e.name === 'step_validation_failed')
  expect(failure?.params.questions).toContain('consent')

  const submitted = events.find((e) => e.name === 'survey_submitted')!
  expect(submitted.params.duration_ms).toBeGreaterThan(0)
  expect(submitted.params.answers).toBeGreaterThan(30)

  const blob = JSON.stringify(events)
  expect(blob).not.toContain(SECRET)
  expect(blob).not.toContain(EMAIL)
  expect(blob).not.toContain('use_again')
  expect(blob).not.toContain('javascript')

  // What track() enforces: every string param is a short identifier.
  const offenders = events.flatMap((e) =>
    Object.entries(e.params).flatMap(([k, v]) =>
      (Array.isArray(v) ? v : [v])
        .filter((x) => typeof x === 'string' && !/^[A-Za-z0-9_.:-]{1,64}$/.test(x))
        .map((x) => `${e.name}.${k}=${String(x)}`),
    ),
  )
  expect(offenders).toEqual([])
  expect(errors).toEqual([])
})
