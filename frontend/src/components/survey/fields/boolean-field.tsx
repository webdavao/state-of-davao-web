import { Label } from '@/components/ui/label'

import { BarCheckbox } from './marks'
import { OPTION_CARD } from './option-card'
import type { FieldProps } from './types'

/** Renders the title beside the box, hence `ownLabel` in the registry. */
export function BooleanField({ question, value, onChange, describedBy, invalid }: FieldProps) {
  return (
    <Label
      htmlFor={question.key}
      className={OPTION_CARD}
    >
      <BarCheckbox
        id={question.key}
        checked={value === true}
        onCheckedChange={(next) => onChange(next === true ? true : undefined)}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="mt-px"
      />
      <span className="text-sm leading-snug">
        {question.title}
        {question.required && (
          <span className="text-destructive" aria-label="required">
            {' *'}
          </span>
        )}
      </span>
    </Label>
  )
}
