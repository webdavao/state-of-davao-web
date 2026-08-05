import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { OTHER_OPTION_KEY } from '@/lib/survey-schema'
import { cn } from '@/lib/utils'

import { OtherInput } from './other-input'
import { shouldColumnise } from './option-layout'
import type { FieldProps } from './types'

/** "3 of 3 selected" style hint, or null when the question has no bounds. */
function selectionHint(min: number | undefined, max: number | undefined, count: number) {
  if (min && max && min === max) return `Choose exactly ${max} — ${count} selected`
  if (max) return `${count} of ${max} selected`
  if (min) return `Choose at least ${min} — ${count} selected`
  return null
}

export function MultiChoiceField({
  question,
  value,
  onChange,
  otherText,
  onOtherChange,
  describedBy,
  invalid,
}: FieldProps) {
  const selected = Array.isArray(value) ? value : []
  const atLimit = question.maxSelect !== undefined && selected.length >= question.maxSelect
  const choseOther = selected.includes(OTHER_OPTION_KEY)
  const hint = selectionHint(question.minSelect, question.maxSelect, selected.length)

  const options = [
    ...(question.options ?? []),
    ...(question.allowOther
      ? [{ key: OTHER_OPTION_KEY, label: question.otherLabel ?? 'Other' }]
      : []),
  ]
  const columns = shouldColumnise(options)

  const toggle = (key: string, checked: boolean) => {
    const next = checked ? [...selected, key] : selected.filter((k) => k !== key)
    onChange(next.length ? next : undefined)
    // Unticking "Other" drops its text, so a stale value cannot be submitted.
    if (key === OTHER_OPTION_KEY && !checked) onOtherChange?.(undefined)
  }

  return (
    <div
      className="grid gap-2"
      role="group"
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
    >
      {/* Announced politely: at the cap this line is the only explanation for
          why the remaining options stopped responding. */}
      {hint && (
        <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {hint}
        </p>
      )}

      <div className={cn('grid gap-2', columns && 'sm:grid-cols-2')}>
        {options.map((option) => {
          const checked = selected.includes(option.key)
          // Blocking further ticks communicates the cap better than rejecting the
          // whole step after the fact.
          const disabled = !checked && atLimit
          return (
            <Label
              key={option.key}
              htmlFor={`${question.key}-${option.key}`}
              className={cn(
                'flex items-start gap-3 rounded-md border border-input p-3 font-normal transition-colors',
                disabled
                  ? 'cursor-not-allowed opacity-50'
                  : 'cursor-pointer hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent',
              )}
            >
              <Checkbox
                id={`${question.key}-${option.key}`}
                checked={checked}
                disabled={disabled}
                onCheckedChange={(next) => toggle(option.key, next === true)}
                className="mt-0.5"
              />
              <span className="text-sm leading-snug">{option.label}</span>
            </Label>
          )
        })}
      </div>

      {/* Outside the option grid so the write-in gets a full-width box in both
          layouts. "Other" is always the last option, so it still reads as
          belonging to the tick above it. */}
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
