import { expect, test } from '@playwright/test'

import { STORYBOOK_URL } from './lib/backend'

/**
 * Storybook, with no backend running — which is the point of the stories.
 *
 * Checks that every story renders rather than asserting on their contents:
 * a story that throws is the failure mode worth catching automatically.
 */

interface IndexEntry {
  id: string
  type: string
  name: string
}

let stories: IndexEntry[]

test.beforeAll(async ({ request }) => {
  const index = await (await request.get(`${STORYBOOK_URL}/index.json`)).json()
  stories = Object.values(index.entries as Record<string, IndexEntry>).filter(
    (e) => e.type === 'story',
  )
  expect(stories.length).toBeGreaterThan(15)
})

test('every story renders without a page error', async ({ page }) => {
  const broken: string[] = []

  for (const story of stories) {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(`${story.id}: ${e}`))
    await page.goto(`/iframe.html?id=${story.id}&viewMode=story`, { waitUntil: 'networkidle' })
    // Text or elements: a loading skeleton is a legitimate story with nothing
    // to read, so "produced no DOM at all" is the failure worth catching.
    const rendered = await page
      .locator('#storybook-root')
      .evaluate((el) => Boolean(el.innerText.trim() || el.querySelector('*')))
      .catch(() => false)
    if (errors.length) broken.push(errors[0])
    else if (!rendered && !story.id.includes('empty')) broken.push(`${story.id}: rendered empty`)
    page.removeAllListeners('pageerror')
  }

  expect(broken).toEqual([])
})

test('Tailwind is applied, not just imported', async ({ page }) => {
  await page.goto('/iframe.html?id=survey-questionrenderer--single-choice&viewMode=story', {
    waitUntil: 'networkidle',
  })
  const styled = await page.evaluate(() => {
    // The first label is the question title, which has no border; the option
    // labels are the ones carrying the utilities.
    const el = document.querySelectorAll('#storybook-root [id^="q-"] label')[1]
    if (!el) return null
    const cs = getComputedStyle(el)
    return { display: cs.display, border: cs.borderTopWidth, radius: cs.borderTopLeftRadius }
  })
  expect(styled).toMatchObject({ display: 'flex', border: '1px' })
  expect(styled?.radius).not.toBe('0px')
})

test('a story is interactive and reports what it would submit', async ({ page }) => {
  await page.goto('/iframe.html?id=survey-questionrenderer--single-choice&viewMode=story', {
    waitUntil: 'networkidle',
  })
  await expect(page.getByTestId('answer-payload')).toHaveText('(omitted)')
  await page.getByRole('radio').nth(2).check()
  await expect(page.getByTestId('answer-payload')).toContainText('1_2')
  await expect(page.getByTestId('validation-verdict')).toHaveText('ok')
})

test('the unsupported-type story degrades instead of crashing', async ({ page }) => {
  await page.goto('/iframe.html?id=survey-questionrenderer--unsupported-type&viewMode=story', {
    waitUntil: 'networkidle',
  })
  await expect(page.getByText('can’t be shown in your browser yet')).toBeVisible()
})

test('the dark theme global takes effect', async ({ page }) => {
  await page.goto(
    '/iframe.html?id=survey-questionrenderer--matrix&viewMode=story&globals=theme:dark',
    { waitUntil: 'networkidle' },
  )
  const bg = await page.evaluate(() => {
    const el = document.querySelector('#storybook-root .dark > div')
    return el ? getComputedStyle(el).backgroundColor : null
  })
  // The theme uses oklch(); its first component is lightness in 0..1.
  const lightness = bg?.startsWith('oklch') ? Number(bg.replace(/oklch\(|\)/g, '').trim().split(/\s+/)[0]) : null
  expect(lightness).not.toBeNull()
  expect(lightness!).toBeLessThan(0.3)
})

test('the form story submits against its stubbed fetch', async ({ page }) => {
  await page.goto('/iframe.html?id=survey-surveyform--last-step&viewMode=story', {
    waitUntil: 'networkidle',
  })
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByText("You're All Set! Thank You.")).toBeVisible()
  await expect(page.getByTestId('analytics-event').filter({ hasText: 'survey_submitted' })).toHaveCount(1)
})

test('a server rejection jumps back to the step that owns it', async ({ page }) => {
  await page.goto('/iframe.html?id=survey-surveyform--server-rejects&viewMode=story', {
    waitUntil: 'networkidle',
  })
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByText('Step 1 of 3')).toBeVisible()
})
