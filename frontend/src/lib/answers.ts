import { isKnownQuestionType } from './survey-schema'
import type {
  AnswerValue,
  Answers,
  EditionSchema,
  FieldErrors,
  Question,
  Section,
} from './survey-schema'

// Client-side mirror of backend/pb_hooks/lib/survey.js. The server is still the
// authority — this exists so respondents see a problem on the step where they
// made it, rather than after pressing submit on the last one.

export function isBlank(value: AnswerValue | undefined): boolean {
  if (value === undefined || value === null || value === '') return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'object') return Object.keys(value).length === 0
  return false
}

/** A question is asked only when its showWhen condition holds. */
export function isVisible(question: Question, answers: Answers): boolean {
  if (!question.showWhen) return true
  return answers[question.showWhen.question] === question.showWhen.equals
}

export function visibleQuestions(section: Section, answers: Answers): Question[] {
  return section.questions.filter((question) => isVisible(question, answers))
}

export function allQuestions(schema: EditionSchema): Question[] {
  return schema.sections.flatMap((section) => section.questions)
}

/** Returns a user-facing problem, or null when the answer is acceptable. */
export function validateQuestion(question: Question, value: AnswerValue | undefined): string | null {
  // A type this build cannot render also cannot be answered, so holding the
  // respondent on the step would be a dead end. Let the server rule on it.
  if (!isKnownQuestionType(question.type)) return null

  if (isBlank(value)) {
    // An unticked consent box reads as blank, so the consent-specific wording
    // has to come before the generic required message.
    if (question.role === 'consent') return 'You must consent before continuing.'
    return question.required ? 'This question is required.' : null
  }

  switch (question.type) {
    case 'boolean':
      if (typeof value !== 'boolean') return 'Expected a yes/no answer.'
      if (question.role === 'consent' && value !== true) {
        return 'You must consent before continuing.'
      }
      return null

    case 'single_choice': {
      const keys = new Set((question.options ?? []).map((o) => o.key))
      if (typeof value !== 'string' || !keys.has(value)) return 'Choose one of the options.'
      return null
    }

    case 'multi_choice': {
      if (!Array.isArray(value)) return 'Choose one or more options.'
      const keys = new Set((question.options ?? []).map((o) => o.key))
      if (value.some((v) => !keys.has(v))) return 'Choose one or more options.'
      if (question.maxSelect && value.length > question.maxSelect) {
        return `Choose at most ${question.maxSelect}.`
      }
      return null
    }

    case 'scale': {
      const { min = 1, max = 5 } = question.scale ?? {}
      const n = Number(value)
      if (!Number.isInteger(n) || n < min || n > max) return `Choose a rating from ${min} to ${max}.`
      return null
    }

    case 'text':
    case 'long_text': {
      if (typeof value !== 'string') return 'Expected text.'
      const text = value.trim()
      if (!text) return question.required ? 'This question is required.' : null
      if (text.length > 5000) return 'Please keep this under 5000 characters.'
      return null
    }

    case 'matrix': {
      if (typeof value !== 'object' || Array.isArray(value)) return 'Answer every row.'
      const picked = value as Record<string, string | string[]>
      const columns = new Set((question.columns ?? []).map((c) => c.key))
      for (const row of question.rows ?? []) {
        const answer = picked[row.key]
        if (isBlank(answer as AnswerValue)) {
          if (question.required) return 'Answer every row.'
          continue
        }
        const picks = Array.isArray(answer) ? answer : [answer]
        if (picks.some((p) => !columns.has(p))) return 'Answer every row.'
      }
      return null
    }

    case 'email': {
      if (typeof value !== 'string') return 'Enter a valid email address.'
      return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim())
        ? null
        : 'Enter a valid email address.'
    }

    default:
      return null
  }
}

/** Problems for every visible question in a section, keyed by question key. */
export function validateSection(section: Section, answers: Answers): FieldErrors {
  const errors: FieldErrors = {}
  for (const question of visibleQuestions(section, answers)) {
    const problem = validateQuestion(question, answers[question.key])
    if (problem) errors[question.key] = problem
  }
  return errors
}

/**
 * Drops answers to questions that are no longer applicable.
 *
 * Without this, changing "Have you built a PWA?" from yes to no would leave the
 * follow-up answer behind, and the server rejects answers to questions it did
 * not ask (`validation_not_applicable`).
 */
export function pruneHidden(schema: EditionSchema, answers: Answers): Answers {
  const out: Answers = {}
  for (const question of allQuestions(schema)) {
    const value = answers[question.key]
    if (value === undefined) continue
    if (!isVisible(question, answers)) continue
    if (isBlank(value)) continue
    out[question.key] = value
  }
  return out
}

/** Sections that still contain at least one visible question. */
export function visibleSections(schema: EditionSchema, answers: Answers): Section[] {
  return schema.sections.filter((section) => visibleQuestions(section, answers).length > 0)
}
