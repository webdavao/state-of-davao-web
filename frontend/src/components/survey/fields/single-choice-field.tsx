import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

import type { FieldProps } from './types'

export function SingleChoiceField({ question, value, onChange, describedBy }: FieldProps) {
  return (
    <RadioGroup
      value={typeof value === 'string' ? value : ''}
      onValueChange={(next) => onChange(next)}
      aria-describedby={describedBy}
      className="gap-2"
    >
      {question.options?.map((option) => (
        <Label
          key={option.key}
          htmlFor={`${question.key}-${option.key}`}
          className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-3 font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent"
        >
          <RadioGroupItem
            id={`${question.key}-${option.key}`}
            value={option.key}
            className="mt-0.5"
          />
          <span className="text-sm leading-snug">{option.label}</span>
        </Label>
      ))}
    </RadioGroup>
  )
}
