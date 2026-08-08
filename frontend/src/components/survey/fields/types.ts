import type { ComponentType } from 'react'

import type { AnswerValue, Question } from '@/lib/survey-schema'

export interface FieldProps {
  question: Question
  value: AnswerValue | undefined
  /** Pass `undefined` to clear the answer — blank values are never submitted. */
  onChange: (value: AnswerValue | undefined) => void
  /** Write-in text for `allowOther` questions. Travels under its own key. */
  otherText?: string
  onOtherChange?: (text: string | undefined) => void
  /** ids of the help and error text, for aria-describedby on the control. */
  describedBy?: string
  /** Failed validation. Becomes `aria-invalid` on the control. */
  invalid?: boolean
}

export type FieldComponent = ComponentType<FieldProps>

export interface FieldRenderer {
  Field: FieldComponent
  /** The control renders the question title itself; chrome skips its heading. */
  ownLabel?: boolean
}
