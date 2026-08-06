import {
  OTHER_MAX_LENGTH,
  OTHER_OPTION_KEY,
  isKnownQuestionType,
  otherAnswerKey,
} from './survey-schema'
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

function matchesGate(value: AnswerValue | undefined, target: string | string[]): boolean {
  const targets = Array.isArray(target) ? target : [target]
  return typeof value === 'string' && targets.includes(value)
}

/** A question is asked only when its showWhen condition holds. */
export function isVisible(question: Question, answers: Answers): boolean {
  const when = question.showWhen
  if (!when) return true
  const value = answers[when.question]
  // Asymmetric on an unanswered gate, by design: see ShowWhen.
  if (when.notEquals !== undefined) return !matchesGate(value, when.notEquals)
  if (when.equals !== undefined) return matchesGate(value, when.equals)
  return true
}

export function visibleQuestions(section: Section, answers: Answers): Question[] {
  return section.questions.filter((question) => isVisible(question, answers))
}

export function allQuestions(schema: EditionSchema): Question[] {
  return schema.sections.flatMap((section) => section.questions)
}

/**
 * The write-in text lives in a sibling payload entry, so it is validated
 * alongside the option that selects it rather than as its own question.
 */
function otherProblem(question: Question, answers: Answers, chose: boolean): string | null {
  const raw = answers[otherAnswerKey(question.key)]
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!chose) return text ? 'Remove the other value or select "Other".' : null
  if (!question.allowOther) return 'Choose one of the options.'
  if (!text) return 'Please say what "Other" is.'
  if (text.length > OTHER_MAX_LENGTH) return `Please keep this under ${OTHER_MAX_LENGTH} characters.`
  return null
}

/** Returns a user-facing problem, or null when the answer is acceptable. */
export function validateQuestion(
  question: Question,
  value: AnswerValue | undefined,
  answers: Answers = {},
): string | null {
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
      if (typeof value !== 'string') return 'Choose one of the options.'
      const chose = value === OTHER_OPTION_KEY
      if (!chose && !keys.has(value)) return 'Choose one of the options.'
      return otherProblem(question, answers, chose)
    }

    case 'multi_choice': {
      if (!Array.isArray(value)) return 'Choose one or more options.'
      const keys = new Set((question.options ?? []).map((o) => o.key))
      if (value.some((v) => !keys.has(v) && v !== OTHER_OPTION_KEY)) {
        return 'Choose one or more options.'
      }
      if (question.maxSelect && value.length > question.maxSelect) {
        return `Choose at most ${question.maxSelect}.`
      }
      // Only when answered — the question itself stays skippable.
      if (question.minSelect && value.length < question.minSelect) {
        return question.minSelect === question.maxSelect
          ? `Choose exactly ${question.minSelect}.`
          : `Choose at least ${question.minSelect}.`
      }
      return otherProblem(question, answers, value.includes(OTHER_OPTION_KEY))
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
    const problem = validateQuestion(question, answers[question.key], answers)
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

    // The write-in text only travels when its option is actually selected;
    // otherwise the server rejects it as text without a choice.
    if (!question.allowOther) continue
    const chose = Array.isArray(value)
      ? value.includes(OTHER_OPTION_KEY)
      : value === OTHER_OPTION_KEY
    const text = answers[otherAnswerKey(question.key)]
    if (chose && typeof text === 'string' && text.trim()) {
      out[otherAnswerKey(question.key)] = text.trim()
    }
  }
  return out
}

/** Sections that still contain at least one visible question. */
export function visibleSections(schema: EditionSchema, answers: Answers): Section[] {
  return schema.sections.filter((section) => visibleQuestions(section, answers).length > 0)
}
