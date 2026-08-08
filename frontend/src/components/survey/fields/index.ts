import type { QuestionType } from '@/lib/survey-schema'

import { BooleanField } from './boolean-field'
import { MatrixField } from './matrix-field'
import { MultiChoiceField } from './multi-choice-field'
import { ScaleField } from './scale-field'
import { SingleChoiceField } from './single-choice-field'
import { TextField } from './text-field'
import type { FieldRenderer } from './types'

/** Total over QuestionType, so a missing entry is a compile error. */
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
 * Undefined when the schema names a type this build predates. Callers must
 * handle that case.
 */
export function getFieldRenderer(type: string): FieldRenderer | undefined {
  return FIELD_RENDERERS[type as QuestionType]
}

export type { FieldComponent, FieldProps, FieldRenderer } from './types'
