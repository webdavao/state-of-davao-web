import { expect, test } from '@playwright/test'

import { answersFor, openDb } from './lib/backend'
import {
  SURVEY_PATH,
  completeSurvey,
  errorSummary,
  fetchSchema,
  gotoSurvey,
  latestResponseId,
  questionError,
  watchErrors,
} from './lib/survey'
import type { Schema } from './lib/survey'

/** The whole survey, filled in and submitted, checked all the way to SQLite. */

let schema: Schema

test.beforeAll(async () => {
  schema = await fetchSchema()
})

test('the landing page leads into the form', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: schema.title, level: 1 })).toBeVisible()

  // Both are derived from the schema, so neither can drift out of date.
  await expect(page.getByText(/Takes \d+([-–]\d+)? minutes/)).toBeVisible()
  await expect(page.getByText(`${schema.sections[0].title}`).first()).toBeVisible()

  await page.getByRole('link', { name: /Start the survey/ }).first().click()
  await expect(page).toHaveURL(new RegExp(`${SURVEY_PATH}\\?step=0`))
  await expect(page.getByText(`Step 1 of ${schema.sections.length}`)).toBeVisible()
})

test('renders the edition and its first step', async ({ page }) => {
  await page.goto(SURVEY_PATH)
  await expect(page.getByRole('heading', { name: schema.sections[0].title }).first()).toBeVisible()
  await expect(page.getByText(`Step 1 of ${schema.sections.length}`)).toBeVisible()
})

test('the honeypot is in the DOM and reachable by no respondent', async ({ page }) => {
  await page.goto(SURVEY_PATH)
  await expect(page.getByRole('heading', { name: schema.sections[0].title }).first()).toBeVisible()

  const honeypot = page.locator('#hp-website')
  await expect(honeypot).toHaveCount(1)
  await expect(honeypot).toHaveAttribute('tabindex', '-1')
  await expect(page.getByRole('textbox', { name: 'Website' })).toHaveCount(0)

  // Rendered, so a filler reading the DOM still finds it, but off the page.
  // `toBeVisible` cannot say this: it means a non-empty box, which an
  // off-screen element still has.
  const box = await honeypot.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.x + box!.width).toBeLessThan(0)
})

test('will not advance past consent unanswered', async ({ page }) => {
  await page.goto(SURVEY_PATH)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(questionError(page, 'consent')).toHaveText('You must consent before continuing.')

  // Step one carries both of the survey's required questions.
  await expect(errorSummary(page)).toBeVisible()
  await expect(errorSummary(page).getByRole('link').first()).toHaveAttribute('href', '#q-consent')
  await expect(errorSummary(page).getByRole('link', { name: /how did you hear/i })).toHaveAttribute(
    'href',
    '#q-heard_about',
  )
})

test('a failed step does not take focus back while it is being fixed', async ({ page }) => {
  await page.goto(SURVEY_PATH)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(errorSummary(page)).toBeFocused()

  const heard = page.locator('#q-heard_about')
  await heard.getByRole('radio', { name: 'Other', exact: true }).check()

  const writeIn = heard.locator('#heard_about-other-text')
  await expect(writeIn).toBeFocused()
  const scrolled = await page.evaluate(() => window.scrollY)

  // The summary once took focus on every revalidation, scrolling the page out
  // from under the caret after one character.
  await writeIn.pressSequentially('a friend', { delay: 20 })
  await expect(writeIn).toHaveValue('a friend')
  await expect(writeIn).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)

  // Still announced on the next rejected attempt.
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(errorSummary(page)).toBeFocused()
})

test('completes end to end and stores what was answered', async ({ page }) => {
  const errors = watchErrors(page)
  await gotoSurvey(page, schema)

  await completeSurvey(page, schema, { text: 'browser answer', email: 'drive@example.com' })
  await expect(page.getByText(schema.closing.title)).toBeVisible()

  const id = latestResponseId()
  const rows = answersFor(id)
  expect(rows.length).toBeGreaterThan(30)

  expect(answersFor(id, 'frontend_frameworks')).toHaveLength(6)
  expect(answersFor(id, 'languages')).toHaveLength(2)
  expect(answersFor(id, 'biggest_challenge')[0].value_text).toContain('browser answer')

  expect(answersFor(id, 'hiring_challenge').length).toBeGreaterThan(0)

  expect(answersFor(id, 'report_email')).toHaveLength(0)
  const db = openDb()
  const subs = db.all<{ email: string }>('select email from report_subscribers')
  db.close()
  expect(subs.some((s) => s.email === 'drive@example.com')).toBe(true)

  expect(errors).toEqual([])
})
