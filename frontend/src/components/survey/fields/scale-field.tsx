import { cn } from '@/lib/utils'
import type { FieldProps } from './types'

export function ScaleField({ question, value, onChange, describedBy }: FieldProps) {
  const { min = 1, max = 5, minLabel, maxLabel } = question.scale ?? {}
  const points = Array.from({ length: max - min + 1 }, (_, i) => min + i)

  return (
    <div className="grid gap-2" aria-describedby={describedBy}>
      <div className="flex flex-wrap gap-2">
        {points.map((point) => {
          const active = Number(value) === point
          return (
            <button
              key={point}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? undefined : point)}
              className={cn(
                'h-11 w-11 rounded-md border text-sm font-medium transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input hover:bg-accent',
              )}
            >
              {point}
            </button>
          )
        })}
      </div>
      {(minLabel || maxLabel) && (
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  )
}
