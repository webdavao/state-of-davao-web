import type { ComponentType } from 'react'

import type { AnswerValue, Question } from '@/lib/survey-schema'

/** Every field component receives exactly this. */
export interface FieldProps {
  question: Question
  value: AnswerValue | undefined
  /** Pass `undefined` to clear the answer — blank values are never submitted. */
  onChange: (value: AnswerValue | undefined) => void
  /**
   * The write-in text, for questions with `allowOther`.
   *
   * It is a separate channel because it lives under its own payload key rather
   * than inside the answer, which keeps a multi-select a plain array of option
   * keys no matter whether "Other" is offered.
   */
  otherText?: string
  onOtherChange?: (text: string | undefined) => void
  /** ids of the help and error text, for aria-describedby on the control. */
  describedBy?: string
  /**
   * The question failed validation.
   *
   * Rendered as `aria-invalid` on the control rather than only as red text
   * underneath it, so the state is announced with the field instead of being
   * left for the respondent to notice on the way past.
   */
  invalid?: boolean
}

export type FieldComponent = ComponentType<FieldProps>

export interface FieldRenderer {
  Field: FieldComponent
  /**
   * Set when the control renders the question title itself, so the shared
   * chrome does not also render a heading above it. A consent checkbox wants
   * its text beside the box, not above.
   */
  ownLabel?: boolean
}
