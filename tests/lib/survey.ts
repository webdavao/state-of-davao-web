import type { Page } from '@playwright/test'

import { BACKEND_URL, EDITION, openDb } from './backend'

// Shared by the browser specs, so a schema change that alters how a type is
// answered gets fixed in one place.

export interface Question {
  key: string
  type: string
  required: boolean
  options?: { key: string; label: string }[]
  rows?: { key: string; label: string }[]
  columns?: { key: string; label: string }[]
  minSelect?: number
  maxSelect?: number
  allowOther?: boolean
  showWhen?: unknown
}

export interface Section {
  key: string
  title: string
  questions: Question[]
}

export interface Schema {
  edition: string
  version: string
  title: string
  status: string
  sections: Section[]
  closing: { title: string; body: string }
}

export async function fetchSchema(): Promise<Schema> {
  const res = await fetch(`${BACKEND_URL}/api/survey/schema/${EDITION}`)
  return res.json() as Promise<Schema>
}

export const allQuestions = (schema: Schema) => schema.sections.flatMap((s) => s.questions)

/** How many options to tick for a multi-select, honouring its bounds. */
export function selectionCount(q: Question): number {
  let want = Math.max(2, q.minSelect ?? 0)
  if (q.maxSelect) want = Math.min(want, q.maxSelect)
  return Math.min(want, q.options?.length ?? 0)
}

export const SURVEY_PATH = '/survey'

/**
 * Waits until the form has rendered. The schema is fetched after load and
 * `fillSection` uses `count()`, which does not auto-wait, so without this the
 * fill runs against an empty page and silently skips every question.
 */
export async function gotoSurvey(page: Page, schema: Schema) {
  await page.goto(SURVEY_PATH)
  await page
    .locator(`#q-${schema.sections[0].questions[0].key}`)
    .waitFor({ state: 'visible', timeout: 15_000 })
}

/** Scoped by id: a failed step prints the same sentence in the summary too. */
export function questionError(page: Page, key: string) {
  return page.locator(`#${key}-error`)
}

/**
 * Matched on both forms of the heading: "One answer needs attention" for a
 * single problem, "N answers need attention" for more.
 */
export function errorSummary(page: Page) {
  return page.getByRole('alert').filter({ hasText: /needs? attention/ })
}

export interface FillOptions {
  text?: string
  email?: string
}

/** Answers every question of a section that is currently on screen. */
export async function fillSection(page: Page, section: Section, opts: FillOptions = {}) {
  const { text = 'sample answer', email = 'you@example.com' } = opts

  for (const q of section.questions) {
    const scope = page.locator(`#q-${q.key}`)
    // Conditional questions always follow their trigger, so filling in order
    // reveals them. The render is a round trip behind and count() does not
    // auto-wait, hence the re-read each pass.
    if (q.showWhen) await scope.waitFor({ state: 'attached', timeout: 2000 }).catch(() => {})
    if ((await scope.count()) === 0) continue

    if (q.type === 'boolean') await scope.getByRole('checkbox').check()
    else if (q.type === 'single_choice') await scope.getByRole('radio').first().check()
    else if (q.type === 'multi_choice') {
      const want = selectionCount(q)
      for (let i = 0; i < want; i++) await scope.getByRole('checkbox').nth(i).check()
    }
    else if (q.type === 'scale') await scope.getByRole('radio').first().check()
    else if (q.type === 'matrix') {
      for (const row of q.rows ?? []) {
        await scope.locator(`input[name="${q.key}-${row.key}"]`).first().check()
      }
    } else if (q.type === 'email') await scope.getByRole('textbox').fill(email)
    else await scope.getByRole('textbox').fill(`${text} for ${q.key}`)
  }
}

/**
 * Waits for the step counter to move rather than a fixed delay, so a step
 * blocked by validation fails here instead of somewhere further along.
 */
export async function advance(
  page: Page,
  { last, nextStep, totalSteps }: { last: boolean; nextStep?: number; totalSteps?: number },
) {
  await page.getByRole('button', { name: last ? 'Submit' : 'Next' }).click()
  if (!last && nextStep && totalSteps) {
    await page
      .getByText(`Step ${nextStep} of ${totalSteps}`)
      .waitFor({ state: 'visible', timeout: 10_000 })
  } else {
    await page.waitForTimeout(350)
  }
}

/** Fills and submits the whole survey, landing on the closing card. */
export async function completeSurvey(page: Page, schema: Schema, opts: FillOptions = {}) {
  const total = schema.sections.length
  for (let i = 0; i < total; i++) {
    await fillSection(page, schema.sections[i], opts)
    await advance(page, { last: i === total - 1, nextStep: i + 2, totalSteps: total })
  }
  await page.waitForSelector(`text=${schema.closing.title}`, { timeout: 10_000 })
}

/** Collects console and page errors for the lifetime of a page. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

/** The id of the most recently stored response. */
export function latestResponseId(): string {
  const db = openDb()
  try {
    return db.one<{ id: string }>('select id from responses order by created desc limit 1').id
  } finally {
    db.close()
  }
}
