import type { ComponentType } from 'react'

import type { AnswerValue, Question } from '@/lib/survey-schema'

/** Every field component receives exactly this. */
export interface FieldProps {
  question: Question
  value: AnswerValue | undefined
  /** Pass `undefined` to clear the answer — blank values are never submitted. */
  onChange: (value: AnswerValue | undefined) => void
  /** ids of the help and error text, for aria-describedby on the control. */
  describedBy?: string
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
