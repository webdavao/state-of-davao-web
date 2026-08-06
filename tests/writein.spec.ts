import { expect, test } from '@playwright/test'

import { answersFor } from './lib/backend'
import {
  advance,
  allQuestions,
  fetchSchema,
  fillSection,
  gotoSurvey,
  latestResponseId,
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
  // Both required questions live on step one, so ticking consent alone does
  // not get past it.
  await fillSection(page, schema.sections[0])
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
  const total = schema.sections.length

  // Located by key rather than by step number: sections get reordered, and a
  // hard-coded index fails several steps later, somewhere unrelated.
  const stepOf = (key: string) =>
    schema.sections.findIndex((s) => s.questions.some((q) => q.key === key))

  for (let i = 0; i < total; i++) {
    if (i === 0) await page.locator('#q-consent').getByRole('checkbox').check()

    if (i === stepOf('primary_role')) {
      const role = page.locator('#q-primary_role')
      await role.getByRole('radio', { name: 'Other' }).check()
      await role.locator('#primary_role-other-text').fill('Developer Advocate')
    }

    if (i === stepOf('languages')) {
      const langs = page.locator('#q-languages')
      await langs.getByRole('checkbox').first().check()
      await langs.getByRole('checkbox', { name: 'Other' }).check()
      await langs.locator('#languages-other-text').fill('Elixir')
    }

    if (i === stepOf('job_priorities')) {
      // The cap is held by disabling what is left, not by validation, so a
      // fourth pick cannot be made here at all. api.spec.ts covers the server
      // rejecting a payload the form itself cannot produce.
      const priorities = page.locator('#q-job_priorities')
      for (let n = 0; n < 3; n++) await priorities.getByRole('checkbox').nth(n).check()
      await expect(priorities.getByRole('checkbox').nth(3)).toBeDisabled()
    }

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
