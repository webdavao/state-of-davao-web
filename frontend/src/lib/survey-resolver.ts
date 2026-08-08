import type { FieldErrors, Resolver } from 'react-hook-form'

import { isVisible, validateQuestion, visibleQuestions } from './answers'
import { otherAnswerKey } from './survey-schema'
import type { Answers, EditionSchema, Question, Section } from './survey-schema'

// Holds no rules of its own: every per-question rule comes from
// `validateQuestion`, and it should stay that way.

/** Field names react-hook-form should own for a section, write-ins included. */
export function sectionFieldNames(section: Section): string[] {
  return section.questions.flatMap((question) =>
    question.allowOther ? [question.key, otherAnswerKey(question.key)] : [question.key],
  )
}

export function allFieldNames(schema: EditionSchema): string[] {
  return schema.sections.flatMap(sectionFieldNames)
}

/** Blank values for every field, so the form is controlled from first render. */
export function emptyAnswers(schema: EditionSchema): Answers {
  const out: Answers = {}
  for (const name of allFieldNames(schema)) out[name] = undefined as never
  return out
}

/**
 * Scoped to one section: validating everything would surface problems on steps
 * the respondent has not reached yet.
 */
export function createSectionResolver(section: Section): Resolver<Answers> {
  return async (values) => {
    const errors: FieldErrors<Answers> = {}

    for (const question of visibleQuestions(section, values)) {
      const problem = validateQuestion(question, values[question.key], values)
      if (problem) {
        errors[question.key] = { type: 'survey', message: problem } as never
      }
    }

    // react-hook-form expects no values at all on failure, not a partial set.
    if (Object.keys(errors).length) return { values: {}, errors }
    return { values, errors: {} }
  }
}

/** Everything still visible, for the final submit. */
export function createSurveyResolver(schema: EditionSchema): Resolver<Answers> {
  return async (values) => {
    const errors: FieldErrors<Answers> = {}

    for (const section of schema.sections) {
      for (const question of section.questions) {
        if (!isVisible(question, values)) continue
        const problem = validateQuestion(question, values[question.key], values)
        if (problem) errors[question.key] = { type: 'survey', message: problem } as never
      }
    }

    if (Object.keys(errors).length) return { values: {}, errors }
    return { values, errors: {} }
  }
}

/** The section that owns a question, for routing a server error to its step. */
export function sectionIndexOf(schema: EditionSchema, questionKey: string): number {
  return schema.sections.findIndex((section) =>
    section.questions.some((q: Question) => q.key === questionKey),
  )
}
