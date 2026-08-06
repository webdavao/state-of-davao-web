import { RadioGroup as RadioGroupPrimitive } from 'radix-ui'

import { cn } from '@/lib/utils'

import type { FieldProps } from './types'

/**
 * A rating scale, on a real radio group: `aria-pressed` buttons announce as
 * independent toggles, with no "3 of 5" and no arrow-key movement between the
 * points.
 */
export function ScaleField({ question, value, onChange, describedBy, invalid }: FieldProps) {
  const { min = 1, max = 5, minLabel, maxLabel, labels } = question.scale ?? {}
  const points = Array.from({ length: Math.max(max - min + 1, 1) }, (_, i) => min + i)
  const selected = typeof value === 'number' ? value : undefined
  // A wrong-length list would silently mislabel the middle, which is worse than
  // the endpoint-only fallback it replaces.
  const pointLabels = labels?.length === points.length ? labels : undefined

  return (
    <div className="grid gap-2">
      <RadioGroupPrimitive.Root
        value={selected === undefined ? '' : String(selected)}
        onValueChange={(next) => onChange(Number(next))}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
      >
        {points.map((point, index) => (
          <RadioGroupPrimitive.Item
            key={point}
            value={String(point)}
            // The word, not the number: "2 of 5" leaves a screen reader user to
            // infer what 2 means, which is the same problem the labels fix.
            aria-label={pointLabels?.[index]}
            // 44px: past the 24px WCAG 2.5.8 floor, at the platform-guideline
            // touch target size.
            className={cn(
              'flex h-11 min-w-0 items-center justify-center rounded-md border border-input text-sm font-medium tabular-nums transition-colors outline-none',
              'hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
              'aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground',
            )}
          >
            {point}
          </RadioGroupPrimitive.Item>
        ))}

        {/* In the same grid as the points, so each label lands under the point
            it names whatever the point count is. Every point is labelled where
            the schema says how: leaving the middle to inference is measurement
            error, and it falls hardest on the respondents least like the
            author. Endpoints only is the fallback. */}
        {pointLabels
          ? pointLabels.map((label, index) => (
              // The button already announces it, so this is decoration.
              <span
                key={points[index]}
                aria-hidden="true"
                className="text-center text-[11px] leading-tight text-balance text-muted-foreground"
              >
                {label}
              </span>
            ))
          : (minLabel || maxLabel) && (
              <>
                <span className="text-xs leading-snug text-muted-foreground">{minLabel}</span>
                <span
                  className="text-right text-xs leading-snug text-muted-foreground"
                  style={{ gridColumn: `span ${Math.max(points.length - 1, 1)}` }}
                >
                  {maxLabel}
                </span>
              </>
            )}
      </RadioGroupPrimitive.Root>

      {/* A radio group cannot be unpicked, and every scale here is optional —
          without this a stray tap is a fabricated data point, not a blank. */}
      {selected !== undefined && (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="justify-self-start rounded-sm text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Clear this answer
        </button>
      )}
    </div>
  )
}
