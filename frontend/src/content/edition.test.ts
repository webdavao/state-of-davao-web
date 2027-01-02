import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { ACTIVE_EDITION, SURVEY_SECTIONS_OVERVIEW, SURVEY_TITLE } from './edition'

interface RawSchemaQuestion {
  showWhen?: unknown
}

interface RawSchemaSection {
  key: string
  title: string
  questions: RawSchemaQuestion[]
}

interface RawSchema {
  edition: string
  title: string
  sections: RawSchemaSection[]
}

function formatQuestionCountLabel(section: RawSchemaSection): string {
  const total = section.questions.length
  const always = section.questions.filter((question) => !question.showWhen).length
  if (always < total) return `${always}–${total} questions`
  return total === 1 ? '1 question' : `${total} questions`
}

describe('static 2026 edition config', () => {
  it('matches backend/schema/2026.json section keys, titles, order, and question counts', () => {
    const schemaPath = fileURLToPath(
      new URL('../../../backend/schema/2026.json', import.meta.url),
    )
    const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as RawSchema

    expect(ACTIVE_EDITION).toBe(schema.edition)
    expect(SURVEY_TITLE).toBe(schema.title)
    expect(SURVEY_SECTIONS_OVERVIEW).toHaveLength(schema.sections.length)

    for (let i = 0; i < schema.sections.length; i++) {
      const actual = SURVEY_SECTIONS_OVERVIEW[i]
      const expected = schema.sections[i]
      expect(actual.key).toBe(expected.key)
      expect(actual.title).toBe(expected.title)
      expect(actual.questionCountLabel).toBe(formatQuestionCountLabel(expected))
    }
  })
})
