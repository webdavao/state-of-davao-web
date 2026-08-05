import { expect, test } from '@playwright/test'

import { answersFor } from './lib/backend'
import {
  advance,
  allQuestions,
  fetchSchema,
  gotoSurvey,
  latestResponseId,
  questionError,
  watchErrors,
} from './lib/survey'
import type { Schema } from './lib/survey'

/**
 * Write-in answers and exact-N selection.
 *
 * Both were live in the Fillout form and lost in the migration, so they are
 * covered from the browser down to the stored row.
 */

let schema: Schema

test.beforeAll(async () => {
  schema = await fetchSchema()
})

test('the questions that offered a write-in still do', () => {
  const keys = allQuestions(schema).filter((q) => q.allowOther).map((q) => q.key)

  // The eleven the Fillout form had, which the migration dropped. Listed rather
  // than counted so adding a write-in elsewhere does not fail this test, while
  // quietly losing one of these still does.
  const fromFillout = [
    'languages',
    'css_tooling',
    'backend_frameworks',
    'databases',
    'deployment_targets',
    'primary_editor',
    'primary_role',
    'industry',
    'event_barriers',
    'desired_community_support',
    // Losing this one removed the ability to self-describe, not just some data.
    'gender_identity',
  ]
  expect(keys).toEqual(expect.arrayContaining(fromFillout))
})

test('reveals a text box on Other and clears it when deselected', async ({ page }) => {
  await gotoSurvey(page, schema)
  await page.locator('#q-consent').getByRole('checkbox').check()
  await advance(page, { last: false, nextStep: 2, totalSteps: schema.sections.length })

  const role = page.locator('#q-primary_role')
  await expect(role.getByText('Other', { exact: true })).toBeVisible()
  await expect(role.locator('#primary_role-other-text')).toHaveCount(0)

  await role.getByRole('radio', { name: 'Other' }).check()
  await expect(role.locator('#primary_role-other-text')).toBeVisible()
  await role.locator('#primary_role-other-text').fill('Developer Advocate')

  // Moving away and back must not leave the old text behind, or it would be
  // submitted against a different choice.
  await role.getByRole('radio').first().check()
  await role.getByRole('radio', { name: 'Other' }).check()
  await expect(role.locator('#primary_role-other-text')).toHaveValue('')
})

test('stores write-ins from both control types', async ({ page }) => {
  const errors = watchErrors(page)
  await gotoSurvey(page, schema)
  await page.locator('#q-consent').getByRole('checkbox').check()
  const total = schema.sections.length
  await advance(page, { last: false, nextStep: 2, totalSteps: total })

  const role = page.locator('#q-primary_role')
  await role.getByRole('radio', { name: 'Other' }).check()
  await role.locator('#primary_role-other-text').fill('Developer Advocate')
  await advance(page, { last: false, nextStep: 3, totalSteps: total })

  const langs = page.locator('#q-languages')
  await langs.getByRole('checkbox').first().check()
  await langs.getByRole('checkbox', { name: 'Other' }).check()
  await langs.locator('#languages-other-text').fill('Elixir')
  await advance(page, { last: false, nextStep: 4, totalSteps: total })

  // job_priorities takes exactly three, so two must not get past this step.
  const priorities = page.locator('#q-job_priorities')
  for (let i = 0; i < 2; i++) await priorities.getByRole('checkbox').nth(i).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(questionError(page, 'job_priorities')).toHaveText('Choose exactly 3.')
  await priorities.getByRole('checkbox').nth(2).check()

  for (let i = 3; i < schema.sections.length; i++) {
    if (await page.locator('#q-heard_about').count()) {
      await page.locator('#q-heard_about').getByRole('radio').first().check()
    }
    await advance(page, { last: i === total - 1, nextStep: i + 2, totalSteps: total })
  }

  await expect(page.getByText(schema.closing.title)).toBeVisible()

  const id = latestResponseId()
  expect(answersFor(id, 'primary_role')[0]).toMatchObject({
    value_key: 'other',
    value_text: 'Developer Advocate',
  })
  expect(answersFor(id, 'languages').find((r) => r.value_key === 'other')?.value_text).toBe('Elixir')
  expect(errors).toEqual([])
})
