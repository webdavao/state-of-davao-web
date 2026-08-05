import { expect, test } from '@playwright/test'

import { answersFor, openDb } from './lib/backend'
import { completeSurvey, fetchSchema, gotoSurvey, latestResponseId, watchErrors } from './lib/survey'
import type { Schema } from './lib/survey'

/** The whole survey, filled in and submitted, checked all the way to SQLite. */

let schema: Schema

test.beforeAll(async () => {
  schema = await fetchSchema()
})

test('renders the edition and its first step', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: schema.title }).first()).toBeVisible()
  await expect(page.getByText(`Step 1 of ${schema.sections.length}`)).toBeVisible()
})

test('will not advance past consent unanswered', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText('You must consent before continuing.')).toBeVisible()
})

test('completes end to end and stores what was answered', async ({ page }) => {
  const errors = watchErrors(page)
  await gotoSurvey(page, schema)

  await completeSurvey(page, schema, { text: 'browser answer', email: 'drive@example.com' })
  await expect(page.getByText(schema.closing.title)).toBeVisible()

  const id = latestResponseId()
  const rows = answersFor(id)
  expect(rows.length).toBeGreaterThan(30)

  // The shapes analysis depends on.
  expect(answersFor(id, 'frontend_frameworks')).toHaveLength(6)
  expect(answersFor(id, 'languages')).toHaveLength(2)
  expect(answersFor(id, 'biggest_challenge')[0].value_text).toContain('browser answer')

  // The conditional question was revealed by answering its trigger.
  expect(answersFor(id, 'pwa_features').length).toBeGreaterThan(0)

  // The promise in the consent copy, checked from the browser side.
  expect(answersFor(id, 'report_email')).toHaveLength(0)
  const db = openDb()
  const subs = db.all<{ email: string }>('select email from report_subscribers')
  db.close()
  expect(subs.some((s) => s.email === 'drive@example.com')).toBe(true)

  expect(errors).toEqual([])
})
