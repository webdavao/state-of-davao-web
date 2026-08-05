import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { FieldProps } from './types'

export function MultiChoiceField({ question, value, onChange, describedBy }: FieldProps) {
  const selected = Array.isArray(value) ? value : []
  const atLimit = question.maxSelect !== undefined && selected.length >= question.maxSelect

  const toggle = (key: string, checked: boolean) => {
    const next = checked ? [...selected, key] : selected.filter((k) => k !== key)
    onChange(next.length ? next : undefined)
  }

  return (
    <div className="grid gap-2" aria-describedby={describedBy}>
      {question.maxSelect !== undefined && (
        <p className="text-xs text-muted-foreground">
          {selected.length} of {question.maxSelect} selected
        </p>
      )}
      {question.options?.map((option) => {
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
  )
}
