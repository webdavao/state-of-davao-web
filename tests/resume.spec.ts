import { expect, test } from '@playwright/test'

import { SURVEY_PATH, advance, fetchSchema, fillSection, gotoSurvey } from './lib/survey'
import type { Schema } from './lib/survey'

/** Answers surviving a reload, offered back rather than restored silently. */

/** Comfortably past the write debounce in survey-form.tsx. */
const DEBOUNCE_SETTLE_MS = 1200

let schema: Schema

test.beforeAll(async () => {
  schema = await fetchSchema()
})

test('offers the draft on return, and restores it on Continue', async ({ page }) => {
  const total = schema.sections.length
  await gotoSurvey(page, schema)

  await fillSection(page, schema.sections[0])
  await advance(page, { last: false, nextStep: 2, totalSteps: total })
  await fillSection(page, schema.sections[1])
  await page.waitForTimeout(DEBOUNCE_SETTLE_MS)

  await page.reload()

  await expect(page.getByRole('heading', { name: 'Pick up where you left off?' })).toBeVisible()
  await expect(page.getByText(/\d+ answers saved from/)).toBeVisible()

  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByText(`Step 2 of ${total}`)).toBeVisible()
  const first = schema.sections[1].questions[0]
  await expect(page.locator(`#q-${first.key}`).getByRole('radio').first()).toBeChecked()
})

test('Start over throws the draft away', async ({ page }) => {
  const total = schema.sections.length
  await gotoSurvey(page, schema)

  await fillSection(page, schema.sections[0])
  await advance(page, { last: false, nextStep: 2, totalSteps: total })
  await fillSection(page, schema.sections[1])
  await page.waitForTimeout(DEBOUNCE_SETTLE_MS)

  await page.reload()
  await page.getByRole('button', { name: 'Start over' }).click()

  await expect(page.getByText(`Step 1 of ${total}`)).toBeVisible()
  const consent = schema.sections[0].questions[0]
  await expect(page.locator(`#q-${consent.key}`).getByRole('checkbox')).not.toBeChecked()

  // And it stays gone: a second visit must not resurrect what was discarded.
  await page.goto(SURVEY_PATH)
  await expect(page.getByRole('heading', { name: 'Pick up where you left off?' })).toHaveCount(0)
})

test('a first visit is never interrupted by a prompt', async ({ page }) => {
  await page.goto(SURVEY_PATH)
  await expect(page.getByText(`Step 1 of ${schema.sections.length}`)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pick up where you left off?' })).toHaveCount(0)
})
