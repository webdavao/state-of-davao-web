import type { QuestionType } from '@/lib/survey-schema'

import { BooleanField } from './boolean-field'
import { MatrixField } from './matrix-field'
import { MultiChoiceField } from './multi-choice-field'
import { ScaleField } from './scale-field'
import { SingleChoiceField } from './single-choice-field'
import { TextField } from './text-field'
import type { FieldRenderer } from './types'

/**
 * The one place that maps a question type to the control that renders it.
 *
 * Typed as a total record over QuestionType, so adding a type to the union
 * without adding a renderer here is a compile error rather than a blank field
 * discovered by a respondent.
 */
export const FIELD_RENDERERS: Record<QuestionType, FieldRenderer> = {
  single_choice: { Field: SingleChoiceField },
  multi_choice: { Field: MultiChoiceField },
  boolean: { Field: BooleanField, ownLabel: true },
  scale: { Field: ScaleField },
  matrix: { Field: MatrixField },
  text: { Field: TextField },
  long_text: { Field: TextField },
  email: { Field: TextField },
}

/**
 * Renderer for a question type, or undefined if there is none.
 *
 * The schema is data served at runtime, so it can legitimately name a type this
 * build has never heard of — a new question type deployed to the backend before
 * the frontend ships. Callers must handle the undefined case.
 */
export function getFieldRenderer(type: string): FieldRenderer | undefined {
  return FIELD_RENDERERS[type as QuestionType]
}

export type { FieldComponent, FieldProps, FieldRenderer } from './types'
