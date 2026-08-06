// Mirrors backend/schema/<edition>.json. The backend serves this verbatim, so
// these types are the contract between the two.

/**
 * Every question type this build understands.
 *
 * The union is derived from the array so the field registry and the validator
 * cannot drift apart, and so a type can be checked at runtime — the schema is
 * data fetched from the server and may name a type added after this build.
 */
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
  /**
   * Holds this option at the end of a shuffled list.
   *
   * For escapes — "none of these", "I am not currently working". Shuffled into
   * the middle they read as ordinary options, and a respondent scanning for
   * their answer trips over the way out. No effect without `shuffle`.
   */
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
  /**
   * One label per point, in order. Fully labelled scales measure better than
   * endpoint-labelled ones, because otherwise every respondent invents their
   * own meaning for the middle. `minLabel`/`maxLabel` remain the fallback for
   * a client that predates this field.
   */
  labels?: string[]
}

/**
 * When a question is asked. Set `equals` or `notEquals`, not both.
 *
 * The two differ on an unanswered gate: `equals` hides (nothing has matched
 * yet), `notEquals` shows (nothing has ruled it out). So gate an add-on branch
 * with `equals`, and use `notEquals` to withdraw a question from the few people
 * it cannot apply to without also withdrawing it from everyone who skipped.
 */
export interface ShowWhen {
  question: string
  /** Matches if the answer is this, or is any one of these. */
  equals?: string | string[]
  /** Matches unless the answer is this, or is any one of these. */
  notEquals?: string | string[]
}

/**
 * Reserved option key for a write-in answer.
 *
 * A question with `allowOther` accepts this key alongside its real options, and
 * the text the respondent typed travels as a sibling payload entry — see
 * `otherAnswerKey`. No schema may define an option with this key.
 */
export const OTHER_OPTION_KEY = 'other'

/**
 * Payload key carrying the write-in text, e.g. `languages__other`.
 *
 * Joined with `__` rather than `.` because react-hook-form reads a dot as a
 * nested path — `languages.other` written onto an array answer is dropped.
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
   * Presents the options (or, on a matrix, the rows) in a per-respondent random
   * order, holding `pin`ned options and the write-in at the end.
   *
   * Only ever set on an unordered list. Shuffling salary bands, experience or a
   * frequency scale destroys the ordering that makes them readable, and matrix
   * *columns* are such a scale — they are never shuffled.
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
  answers: Answers
}

export interface SubmitResult {
  id: string
  edition: string
  answers: number
}

/** Per-question failures returned by the backend, keyed by question key. */
export type FieldErrors = Record<string, string>
