import { describe, expect, it } from 'vitest'

import {
  allFieldNames,
  createSectionResolver,
  createSurveyResolver,
  emptyAnswers,
  sectionFieldNames,
  sectionIndexOf,
} from './survey-resolver'
import type { EditionSchema, Question } from './survey-schema'

// The resolver holds no rules of its own — it converts the schema into
// something react-hook-form can call. These tests pin that contract.

const q = (over: Partial<Question> & Pick<Question, 'key' | 'type'>): Question => ({
  title: over.key,
  required: false,
  ...over,
})

const schema = {
  edition: '2026',
  version: 'test',
  title: 'test',
  status: 'open',
  sections: [
    {
      key: 'consent',
      title: 'Consent',
      questions: [q({ key: 'consent', type: 'boolean', role: 'consent', required: true })],
    },
    {
      key: 'about',
      title: 'About',
      questions: [
        q({
          key: 'primary_editor',
          type: 'single_choice',
          allowOther: true,
          options: [{ key: 'vscode', label: 'VS Code' }],
        }),
        q({ key: 'note', type: 'text' }),
      ],
    },
  ],
  closing: { title: '', body: '' },
} as EditionSchema

describe('field names', () => {
  it('includes a write-in sibling only where one is offered', () => {
    expect(sectionFieldNames(schema.sections[1])).toEqual([
      'primary_editor',
      'primary_editor__other',
      'note',
    ])
  })

  it('covers every question in the survey', () => {
    expect(allFieldNames(schema)).toContain('consent')
    expect(allFieldNames(schema)).toContain('note')
  })

  it('seeds every field so the form is controlled from first render', () => {
    const empty = emptyAnswers(schema)
    expect(Object.keys(empty).sort()).toEqual(allFieldNames(schema).sort())
  })
})

describe('createSectionResolver', () => {
  it('returns the values untouched when the section passes', async () => {
    const resolve = createSectionResolver(schema.sections[1])
    const values = { primary_editor: 'vscode', note: 'hi' }
    const result = await resolve(values, undefined, { fields: {}, shouldUseNativeValidation: false })
    expect(result.errors).toEqual({})
    expect(result.values).toEqual(values)
  })

  it('returns no values at all on failure, as the union requires', async () => {
    const resolve = createSectionResolver(schema.sections[0])
    const result = await resolve({}, undefined, { fields: {}, shouldUseNativeValidation: false })
    // react-hook-form treats a partial value set on failure as success.
    expect(result.values).toEqual({})
    expect(result.errors).toHaveProperty('consent')
  })

  it('reports the write-in problem against the question, not the sibling key', async () => {
    const resolve = createSectionResolver(schema.sections[1])
    const result = await resolve(
      { primary_editor: 'other' },
      undefined,
      { fields: {}, shouldUseNativeValidation: false },
    )
    expect(result.errors).toHaveProperty('primary_editor')
    expect(result.errors).not.toHaveProperty('primary_editor__other')
  })

  it('ignores questions from other sections', async () => {
    // Validating everything would surface problems on steps the respondent has
    // not reached yet.
    const resolve = createSectionResolver(schema.sections[1])
    const result = await resolve({}, undefined, { fields: {}, shouldUseNativeValidation: false })
    expect(result.errors).not.toHaveProperty('consent')
  })
})

describe('createSurveyResolver', () => {
  it('covers every section at once', async () => {
    const resolve = createSurveyResolver(schema)
    const result = await resolve({}, undefined, { fields: {}, shouldUseNativeValidation: false })
    expect(result.errors).toHaveProperty('consent')
  })
})

describe('sectionIndexOf', () => {
  it('finds the section that owns a question, for routing server errors', () => {
    expect(sectionIndexOf(schema, 'consent')).toBe(0)
    expect(sectionIndexOf(schema, 'note')).toBe(1)
    expect(sectionIndexOf(schema, 'nope')).toBe(-1)
  })
})
