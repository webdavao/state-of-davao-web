import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { OTHER_OPTION_KEY } from '@/lib/survey-schema'

import { OtherInput } from './other-input'
import type { FieldProps } from './types'

export function SingleChoiceField({
  question,
  value,
  onChange,
  otherText,
  onOtherChange,
  describedBy,
}: FieldProps) {
  const selected = typeof value === 'string' ? value : ''
  const choseOther = selected === OTHER_OPTION_KEY

  const options = [
    ...(question.options ?? []),
    ...(question.allowOther
      ? [{ key: OTHER_OPTION_KEY, label: question.otherLabel ?? 'Other' }]
      : []),
  ]

  return (
    <RadioGroup
      value={selected}
      onValueChange={(next) => {
        onChange(next)
        // Moving off "Other" drops the text, so a stale value cannot be
        // submitted alongside a different choice.
        if (next !== OTHER_OPTION_KEY) onOtherChange?.(undefined)
      }}
      aria-describedby={describedBy}
      className="gap-2"
    >
      {options.map((option) => (
        <div key={option.key} className="grid gap-2">
          <Label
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

          {option.key === OTHER_OPTION_KEY && choseOther && (
            <OtherInput
              id={`${question.key}-other-text`}
              value={otherText ?? ''}
              onChange={(text) => onOtherChange?.(text)}
              autoFocus
            />
          )}
        </div>
      ))}
    </RadioGroup>
  )
}
