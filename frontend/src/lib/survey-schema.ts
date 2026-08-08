// Mirrors backend/schema/<edition>.json, which the backend serves verbatim.

// Derived from the array rather than declared, so a type served by a newer
// backend can be checked at runtime.
export const QUESTION_TYPES = [
  'single_choice',
  'multi_choice',
  'boolean',
  'text',
  'long_text',
  'scale',
  'matrix',
  'email',
] as const

export type QuestionType = (typeof QUESTION_TYPES)[number]

export function isKnownQuestionType(type: string): type is QuestionType {
  return (QUESTION_TYPES as readonly string[]).includes(type)
}

export type QuestionRole = 'consent' | 'report_email'

export type EditionStatus = 'draft' | 'open' | 'closed'

export interface Option {
  key: string
  label: string
  /** Holds this option at the end of a shuffled list. No effect without `shuffle`. */
  pin?: boolean
}

/** A sub-heading rendered immediately before a question. */
export interface Lead {
  title?: string
  body?: string
}

export interface Scale {
  min: number
  max: number
  minLabel?: string
  maxLabel?: string
  /** One label per point, in order. `minLabel`/`maxLabel` are the fallback. */
  labels?: string[]
}

/**
 * Set `equals` or `notEquals`, not both. They differ on an unanswered gate:
 * `equals` hides (nothing has matched yet), `notEquals` shows (nothing has
 * ruled it out).
 */
export interface ShowWhen {
  question: string
  /** Matches if the answer is this, or is any one of these. */
  equals?: string | string[]
  /** Matches unless the answer is this, or is any one of these. */
  notEquals?: string | string[]
}

/** Reserved: no schema may define an option with this key. */
export const OTHER_OPTION_KEY = 'other'

/**
 * Payload key carrying the write-in text, e.g. `languages__other`. Joined with
 * `__` rather than `.`, which react-hook-form reads as a nested path.
 */
export function otherAnswerKey(questionKey: string): string {
  return `${questionKey}__${OTHER_OPTION_KEY}`
}

export const OTHER_MAX_LENGTH = 200

export interface Question {
  key: string
  type: QuestionType
  title: string
  required: boolean
  /** Guidance shown with the question. Markdown. */
  help?: string
  /** `consent` must be answered true; `report_email` is stored separately. */
  role?: QuestionRole
  lead?: Lead
  /** Cap on multi_choice selections. */
  maxSelect?: number
  /** Floor on multi_choice selections, applied only when the question is answered. */
  minSelect?: number
  /** Offers a write-in option on single_choice and multi_choice. */
  allowOther?: boolean
  /** Label for the write-in option. Defaults to "Other". */
  otherLabel?: string
  /**
   * Per-respondent random order for the options, or a matrix's rows, holding
   * `pin`ned options and the write-in at the end. Unordered lists only.
   */
  shuffle?: boolean
  showWhen?: ShowWhen
  scale?: Scale
  options?: Option[]
  /** matrix only */
  rows?: Option[]
  columns?: Option[]
  multiple?: boolean
}

export interface Section {
  key: string
  title: string
  /** Markdown. */
  description?: string
  /** Markdown callout. */
  note?: string
  image?: string
  questions: Question[]
}

export interface Closing {
  title: string
  /** Markdown. */
  body: string
}

export interface EditionSchema {
  edition: string
  version: string
  title: string
  status: EditionStatus
  sections: Section[]
  closing: Closing
}

export interface EditionSummary {
  edition: string
  version: string
  title: string
  status: EditionStatus
}

/** One answer, shaped by question type. Matrix maps row key -> column key(s). */
export type AnswerValue =
  | boolean
  | string
  | string[]
  | number
  | Record<string, string | string[]>

export type Answers = Record<string, AnswerValue>

export interface SubmitPayload {
  edition: string
  source?: string
  /** The honeypot. Always sent, and empty for anyone who filled the form. */
  hp?: string
  answers: Answers
}

export interface SubmitResult {
  id: string
  edition: string
  answers: number
}

/** Per-question failures returned by the backend, keyed by question key. */
export type FieldErrors = Record<string, string>
