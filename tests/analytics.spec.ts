import { expect, test } from '@playwright/test'

import { completeSurvey, fetchSchema, gotoSurvey, questionError, watchErrors } from './lib/survey'
import type { Schema } from './lib/survey'

/**
 * The analytics funnel, and the property that matters more: that nothing a
 * respondent typed or chose reaches an event.
 *
 * A capturing provider is installed before the app boots, which is how a
 * configured provider behaves in production — events raised during load are
 * queued until one is available.
 */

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
    const w = window as unknown as { __events: unknown[]; __ready: Promise<void> }
    w.__events = []
    w.__ready = import('/src/lib/analytics/index.ts').then((mod) => {
      mod.setAnalyticsProvider({
        track: (name: string, params: Record<string, unknown>) =>
          w.__events.push({ name, params }),
      })
    })
  })

  await gotoSurvey(page, schema)
  await page.evaluate(() => (window as unknown as { __ready: Promise<void> }).__ready)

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

  // The property worth having a test for at all.
  const blob = JSON.stringify(events)
  expect(blob).not.toContain(SECRET)
  expect(blob).not.toContain(EMAIL)
  expect(blob).not.toContain('use_again')
  expect(blob).not.toContain('javascript')

  // Every string param is a short identifier, which is what track() enforces.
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

test('refuses to send an event carrying answer content', async ({ page }) => {
  await gotoSurvey(page, schema)

  const result = await page.evaluate(async () => {
    const mod = await import('/src/lib/analytics/index.ts')
    const seen: unknown[] = []
    mod.setAnalyticsProvider({ track: (n: string, p: unknown) => seen.push({ n, p }) })

    const out: Record<string, unknown> = {}
    mod.track({ name: 'step_completed', edition: '2026', section: 'about_you', index: 1 })
    out.legitimateDelivered = seen.length === 1

    try {
      mod.track({
        name: 'step_completed',
        edition: '2026',
        section: 'The biggest challenge is hiring',
        index: 1,
      })
      out.leakThrew = false
    } catch {
      out.leakThrew = true
    }

    try {
      mod.track({
        name: 'step_validation_failed',
        edition: '2026',
        section: 'x',
        index: 0,
        questions: ['ok_key', 'i typed this answer'],
      })
      out.arrayLeakThrew = false
    } catch {
      out.arrayLeakThrew = true
    }

    out.delivered = seen.length
    return out
  })

  expect(result.legitimateDelivered).toBe(true)
  // In dev the guard throws with the offending field named; in production the
  // event is dropped rather than sent.
  expect(result.leakThrew).toBe(true)
  expect(result.arrayLeakThrew).toBe(true)
  expect(result.delivered).toBe(1)
})
