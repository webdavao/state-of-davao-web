import { Label } from '@/components/ui/label'
import { RadioGroup } from '@/components/ui/radio-group'
import { OTHER_OPTION_KEY } from '@/lib/survey-schema'
import { cn } from '@/lib/utils'

import { GlobeRadio } from './marks'
import { OPTION_CARD } from './option-card'
import { OtherInput } from './other-input'
import { shouldColumnise } from './option-layout'
import type { FieldProps } from './types'

export function SingleChoiceField({
  question,
  value,
  onChange,
  otherText,
  onOtherChange,
  describedBy,
  invalid,
}: FieldProps) {
  const selected = typeof value === 'string' ? value : ''
  const choseOther = selected === OTHER_OPTION_KEY

  const options = [
    ...(question.options ?? []),
    ...(question.allowOther
      ? [{ key: OTHER_OPTION_KEY, label: question.otherLabel ?? 'Other' }]
      : []),
  ]
  const columns = shouldColumnise(options)

  return (
    <div className="grid gap-2">
      <RadioGroup
        value={selected}
        onValueChange={(next) => {
          onChange(next)
          // Moving off "Other" drops the text, so a stale value cannot be
          // submitted alongside a different choice.
          if (next !== OTHER_OPTION_KEY) onOtherChange?.(undefined)
        }}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className={cn('gap-2', columns && 'sm:grid sm:grid-cols-2')}
      >
        {options.map((option) => (
          <Label
            key={option.key}
            htmlFor={`${question.key}-${option.key}`}
            className={OPTION_CARD}
          >
            <GlobeRadio
              id={`${question.key}-${option.key}`}
              value={option.key}
              className="mt-px"
            />
            <span className="text-sm leading-snug">{option.label}</span>
          </Label>
        ))}
      </RadioGroup>

      {/* After the list, not nested under its option: in the two-column layout
          a write-in confined to one cell is half a text box. */}
      {choseOther && (
        <OtherInput
          id={`${question.key}-other-text`}
          value={otherText ?? ''}
          onChange={(text) => onOtherChange?.(text)}
          autoFocus
        />
      )}
    </div>
  )
}
