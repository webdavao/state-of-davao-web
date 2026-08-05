import { expect, test } from '@playwright/test'

import { answersFor } from './lib/backend'
import { advance, allQuestions, fetchSchema, gotoSurvey, latestResponseId, watchErrors } from './lib/survey'
import type { Schema } from './lib/survey'

/**
 * The path optionality creates: skip everything the survey allows you to skip.
 *
 * Worth its own suite because it is the journey most likely to break silently
 * when a `required` flag is added without thinking.
 */

let schema: Schema

test.beforeAll(async () => {
  schema = await fetchSchema()
})

test('only consent and heard_about are required', () => {
  const required = allQuestions(schema).filter((q) => q.required).map((q) => q.key)
  expect(required).toEqual(['consent', 'heard_about'])
})

test('answering only those two reaches the end', async ({ page }) => {
  const errors = watchErrors(page)
  await gotoSurvey(page, schema)

  let asterisks = 0
  for (let i = 0; i < schema.sections.length; i++) {
    if (i === 0) await page.locator('#q-consent').getByRole('checkbox').check()
    if (await page.locator('#q-heard_about').count()) {
      await page.locator('#q-heard_about').getByRole('radio').first().check()
    }
    asterisks += await page.locator('[aria-label="required"]').count()
    await advance(page, {
      last: i === schema.sections.length - 1,
      nextStep: i + 2,
      totalSteps: schema.sections.length,
    })
  }

  await expect(page.getByText(schema.closing.title)).toBeVisible()
  // One marker on each of the two required questions, and nowhere else.
  expect(asterisks).toBe(2)

  const stored = answersFor(latestResponseId()).map((r) => r.question_key).sort()
  expect(stored).toEqual(['consent', 'heard_about'])
  expect(errors).toEqual([])
})
