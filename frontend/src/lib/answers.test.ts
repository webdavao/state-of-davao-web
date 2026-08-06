import { describe, expect, it } from 'vitest'

import { isVisible, pruneHidden, validateQuestion, validateSection } from './answers'
import { otherAnswerKey } from './survey-schema'
import type { EditionSchema, Question, Section } from './survey-schema'

// The rules here are the client half of a pair — backend/pb_hooks/lib/survey.js
// is the other. These tests pin the behaviour that has to match.

const q = (over: Partial<Question> & Pick<Question, 'key' | 'type'>): Question => ({
  title: over.key,
  required: false,
  ...over,
})

const choice = q({
  key: 'primary_editor',
  type: 'single_choice',
  options: [
    { key: 'vscode', label: 'VS Code' },
    { key: 'neovim', label: 'Neovim' },
  ],
})

const multi = q({
  key: 'languages',
  type: 'multi_choice',
  options: [
    { key: 'js', label: 'JavaScript' },
    { key: 'ts', label: 'TypeScript' },
    { key: 'go', label: 'Go' },
    { key: 'rust', label: 'Rust' },
  ],
})

describe('required vs optional', () => {
  it('accepts a blank answer to an optional question', () => {
    expect(validateQuestion(choice, undefined)).toBeNull()
  })

  it('rejects a blank answer to a required question', () => {
    expect(validateQuestion({ ...choice, required: true }, undefined)).toMatch(/required/i)
  })

  it('rejects blank consent regardless of the required flag', () => {
    // Enforced by role so a stray schema edit cannot switch the gate off.
    const consent = q({ key: 'consent', type: 'boolean', role: 'consent', required: false })
    expect(validateQuestion(consent, undefined)).toMatch(/consent/i)
    expect(validateQuestion(consent, false)).toMatch(/consent/i)
    expect(validateQuestion(consent, true)).toBeNull()
  })

  it('still validates the value of an optional question', () => {
    expect(validateQuestion(choice, 'emacs')).not.toBeNull()
    expect(validateQuestion(choice, 'vscode')).toBeNull()
  })
})

describe('selection bounds', () => {
  const bounded = { ...multi, minSelect: 3, maxSelect: 3 }

  it('leaves a bounded question skippable', () => {
    expect(validateQuestion(bounded, undefined)).toBeNull()
  })

  it('rejects too few and too many, accepts the exact count', () => {
    expect(validateQuestion(bounded, ['js', 'ts'])).toMatch(/exactly 3/)
    expect(validateQuestion(bounded, ['js', 'ts', 'go', 'rust'])).toMatch(/at most 3/)
    expect(validateQuestion(bounded, ['js', 'ts', 'go'])).toBeNull()
  })

  it('says "at least" when only a floor is set', () => {
    expect(validateQuestion({ ...multi, minSelect: 2 }, ['js'])).toMatch(/at least 2/)
  })
})

describe('write-in answers', () => {
  const withOther = { ...choice, allowOther: true }
  const key = otherAnswerKey('primary_editor')

  it('uses __ so react-hook-form does not read it as a nested path', () => {
    expect(key).toBe('primary_editor__other')
    expect(key).not.toContain('.')
  })

  it('requires text when other is chosen', () => {
    expect(validateQuestion(withOther, 'other', { primary_editor: 'other' })).toMatch(/other/i)
    expect(
      validateQuestion(withOther, 'other', { primary_editor: 'other', [key]: 'Helix' }),
    ).toBeNull()
  })

  it('rejects text without the choice behind it', () => {
    expect(
      validateQuestion(withOther, 'vscode', { primary_editor: 'vscode', [key]: 'Helix' }),
    ).not.toBeNull()
  })

  it('rejects other on a question that does not offer it', () => {
    expect(validateQuestion(choice, 'other', { primary_editor: 'other' })).not.toBeNull()
  })

  it('caps the length', () => {
    const long = { primary_editor: 'other', [key]: 'x'.repeat(250) }
    expect(validateQuestion(withOther, 'other', long)).toMatch(/200/)
  })

  it('accepts other alongside real options on a multi-select', () => {
    const m = { ...multi, allowOther: true }
    const answers = { languages: ['js', 'other'], languages__other: 'Elixir' }
    expect(validateQuestion(m, ['js', 'other'], answers)).toBeNull()
  })
})

describe('other value types', () => {
  it('bounds a scale to its declared range', () => {
    const scale = q({ key: 'satisfaction', type: 'scale', scale: { min: 1, max: 5 } })
    expect(validateQuestion(scale, 0)).toMatch(/1 to 5/)
    expect(validateQuestion(scale, 6)).toMatch(/1 to 5/)
    expect(validateQuestion(scale, 4)).toBeNull()
  })

  it('accepts a partially answered matrix when optional', () => {
    const matrix = q({
      key: 'frameworks',
      type: 'matrix',
      rows: [
        { key: 'react', label: 'React' },
        { key: 'vue', label: 'Vue' },
      ],
      columns: [{ key: 'use_again', label: 'Use again' }],
    })
    expect(validateQuestion(matrix, { react: 'use_again' })).toBeNull()
    expect(validateQuestion({ ...matrix, required: true }, { react: 'use_again' })).not.toBeNull()
    expect(validateQuestion(matrix, { react: 'bogus' })).not.toBeNull()
  })

  it('checks email shape', () => {
    const email = q({ key: 'report_email', type: 'email', role: 'report_email' })
    expect(validateQuestion(email, 'nope')).not.toBeNull()
    expect(validateQuestion(email, 'a@b.co')).toBeNull()
  })

  it('defers a question type this build cannot render', () => {
    // The schema is fetched at runtime and can name a newer type; blocking on
    // it would trap the respondent on a question with no control.
    const future = { ...q({ key: 'ranked', type: 'ranking' as never }), required: true }
    expect(validateQuestion(future, undefined)).toBeNull()
  })
})

describe('visibility', () => {
  const trigger = q({
    key: 'pwa_built',
    type: 'single_choice',
    options: [
      { key: 'yes', label: 'Yes' },
      { key: 'no', label: 'No' },
    ],
  })
  const dependent = q({
    key: 'pwa_features',
    type: 'multi_choice',
    required: true,
    showWhen: { question: 'pwa_built', equals: 'yes' },
    options: [{ key: 'manifest', label: 'Manifest' }],
  })

  it('hides a question whose condition does not hold', () => {
    expect(isVisible(dependent, { pwa_built: 'no' })).toBe(false)
    expect(isVisible(dependent, { pwa_built: 'yes' })).toBe(true)
  })

  it('accepts a list of matching answers', () => {
    const anyOf = q({
      key: 'follow_up',
      type: 'text',
      showWhen: { question: 'role', equals: ['frontend', 'fullstack'] },
    })
    expect(isVisible(anyOf, { role: 'fullstack' })).toBe(true)
    expect(isVisible(anyOf, { role: 'backend' })).toBe(false)
  })

  it('shows a notEquals question until the gate rules it out', () => {
    // The asymmetry is the point: an unanswered gate hides an `equals` branch
    // and shows a `notEquals` one, so withdrawing a question from the few it
    // cannot apply to does not also withdraw it from everyone who skipped.
    const unless = q({
      key: 'job_satisfaction',
      type: 'scale',
      showWhen: { question: 'employment_status', notEquals: ['unemployed_looking'] },
    })
    expect(isVisible(unless, {})).toBe(true)
    expect(isVisible(unless, { employment_status: 'employed_ft' })).toBe(true)
    expect(isVisible(unless, { employment_status: 'unemployed_looking' })).toBe(false)
  })

  it('skips hidden questions when validating a section', () => {
    const section: Section = { key: 's', title: 'S', questions: [trigger, dependent] }
    expect(validateSection(section, { pwa_built: 'no' })).toEqual({})
    expect(validateSection(section, { pwa_built: 'yes' })).toHaveProperty('pwa_features')
  })
})

describe('pruneHidden', () => {
  const schema = {
    edition: '2026',
    version: 'test',
    title: 'test',
    status: 'open',
    sections: [
      {
        key: 's',
        title: 'S',
        questions: [
          q({ key: 'pwa_built', type: 'single_choice', options: [{ key: 'no', label: 'No' }] }),
          q({
            key: 'pwa_features',
            type: 'multi_choice',
            showWhen: { question: 'pwa_built', equals: 'yes' },
            options: [{ key: 'manifest', label: 'Manifest' }],
          }),
          { ...multi, allowOther: true },
        ],
      },
    ],
    closing: { title: '', body: '' },
  } as EditionSchema

  it('drops answers to questions that stopped applying', () => {
    // The server rejects answers to questions it did not ask, so a stale
    // follow-up has to be removed rather than sent.
    const out = pruneHidden(schema, { pwa_built: 'no', pwa_features: ['manifest'] })
    expect(out).toEqual({ pwa_built: 'no' })
  })

  it('carries write-in text only while its option is selected', () => {
    const chosen = pruneHidden(schema, {
      languages: ['js', 'other'],
      languages__other: ' Elixir ',
    })
    expect(chosen.languages__other).toBe('Elixir')

    const dropped = pruneHidden(schema, { languages: ['js'], languages__other: 'Elixir' })
    expect(dropped).not.toHaveProperty('languages__other')
  })

  it('drops blank answers entirely', () => {
    expect(pruneHidden(schema, { languages: [] })).toEqual({})
  })
})
