// Mirrors backend/schema/<edition>.json. The backend serves this verbatim, so
// these types are the contract between the two.

export type QuestionType =
  | 'single_choice'
  | 'multi_choice'
  | 'boolean'
  | 'text'
  | 'long_text'
  | 'scale'
  | 'matrix'
  | 'email'

export type QuestionRole = 'consent' | 'report_email'

export type EditionStatus = 'draft' | 'open' | 'closed'

export interface Option {
  key: string
  label: string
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
}

export interface ShowWhen {
  question: string
  equals: string
}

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
