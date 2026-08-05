import { RadioGroup as RadioGroupPrimitive } from 'radix-ui'

import { cn } from '@/lib/utils'

import type { FieldProps } from './types'

/**
 * A rating scale.
 *
 * Built on a real radio group rather than a row of `aria-pressed` buttons. The
 * old version announced as five independent toggles, so a screen-reader user
 * got no sense of a scale, no "3 of 5", and no arrow-key movement between the
 * points — while a sighted user could see all of that at a glance. One choice
 * out of an ordered set is exactly what a radio group is for.
 *
 * Points are laid out as equal columns so the anchor labels sit under the ends
 * they describe instead of drifting to the edges of the container.
 */
export function ScaleField({ question, value, onChange, describedBy, invalid }: FieldProps) {
  const { min = 1, max = 5, minLabel, maxLabel } = question.scale ?? {}
  const points = Array.from({ length: Math.max(max - min + 1, 1) }, (_, i) => min + i)
  const selected = typeof value === 'number' ? value : undefined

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
        {points.map((point) => (
          <RadioGroupPrimitive.Item
            key={point}
            value={String(point)}
            // 44px tall: comfortably past the 24px WCAG 2.5.8 floor, and the
            // size the platform guidelines settle on for a touch target.
            className={cn(
              'flex h-11 min-w-0 items-center justify-center rounded-md border border-input text-sm font-medium tabular-nums transition-colors outline-none',
              'hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
              'aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground',
            )}
          >
            {point}
          </RadioGroupPrimitive.Item>
        ))}

        {/* Anchors sit in the same grid as the points, so each one lands under
            the end it names however many points the scale has. */}
        {(minLabel || maxLabel) && (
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

      {/* A radio group cannot be unpicked by clicking the picked one, and every
          scale here is optional — without this a stray tap becomes a permanent
          answer, which is a fabricated data point rather than a blank. */}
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
