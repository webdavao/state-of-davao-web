import type { FieldErrors, Resolver } from 'react-hook-form'

import { isVisible, validateQuestion, visibleQuestions } from './answers'
import { otherAnswerKey } from './survey-schema'
import type { Answers, EditionSchema, Question, Section } from './survey-schema'

/**
 * Turns the survey schema into a react-hook-form resolver.
 *
 * The schema is data fetched at runtime, so there is no static shape to declare
 * — a validation schema written by hand would have to be regenerated on every
 * edition anyway. Deriving the resolver from the same schema the form renders
 * keeps the two from ever disagreeing about what exists.
 *
 * It delegates the per-question rules to `validateQuestion`, which is the
 * deliberate mirror of `backend/pb_hooks/lib/survey.js`. That keeps one client
 * implementation rather than adding a third expression of the same rules.
 */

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
 * Validates one section.
 *
 * Scoped to a section rather than the whole survey because that is the unit the
 * respondent is looking at: validating everything would surface problems on
 * steps they have not reached yet.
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

    // ResolverResult is a discriminated union: on failure react-hook-form
    // expects no values at all, not a partial set.
    if (Object.keys(errors).length) return { values: {}, errors }
    return { values, errors: {} }
  }
}

/**
 * Validates everything the respondent can still see, for the final submit.
 *
 * A question hidden by `showWhen` is not the respondent's problem, so it is
 * skipped here exactly as it is skipped on the server.
 */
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
