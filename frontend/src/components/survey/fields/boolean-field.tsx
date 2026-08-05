import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import type { FieldProps } from './types'

/** Renders the question title beside the box, so the registry marks it ownLabel. */
export function BooleanField({ question, value, onChange, describedBy, invalid }: FieldProps) {
  return (
    <Label
      htmlFor={question.key}
      className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-3 font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent"
    >
      <Checkbox
        id={question.key}
        checked={value === true}
        onCheckedChange={(next) => onChange(next === true ? true : undefined)}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="mt-0.5"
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
