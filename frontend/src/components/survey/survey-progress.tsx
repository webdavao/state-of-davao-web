import { cn } from '@/lib/utils'
import { stepProgress } from '@/lib/progress'

interface SurveyProgressProps {
  sections: { key: string; title: string }[]
  index: number
  /** Visible questions answered on this step. */
  answered: number
  /** Visible questions on this step. */
  total: number
}

/**
 * Sticky step header: where you are, how much is left, and how the current
 * step is going.
 *
 * One segment per section rather than a single continuous bar, because the
 * honest answer to "how long is this" is a count of parts, not a percentage.
 * It stays pinned so that answer is still available three screens into the
 * longest step, which is exactly where it stops being obvious.
 */
export function SurveyProgress({ sections, index, answered, total }: SurveyProgressProps) {
  const { percent, fills } = stepProgress({
    sections: sections.length,
    index,
    answered,
    total,
  })
  const current = sections[Math.min(Math.max(index, 0), sections.length - 1)]

  return (
    // Opaque, not translucent: questions scrolling underneath a frosted bar
    // read as a rendering fault, and the bar has to stay legible over whatever
    // happens to be behind it.
    <div className="sticky top-0 z-30 -mx-4 border-b border-border/60 bg-background px-4 py-3">
      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          {/* Kept as one string: the browser tests wait on it to know a step
              actually changed, rather than sleeping and hoping. */}
          <span className="shrink-0 font-medium tabular-nums">
            Step {index + 1} of {sections.length}
          </span>
          <span className="truncate text-muted-foreground">{current?.title}</span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          aria-label={`Survey progress: step ${index + 1} of ${sections.length}`}
          className="flex gap-1"
        >
          {fills.map((fill, i) => (
            <div
              key={sections[i]?.key ?? i}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
            >
              <div
                className={cn(
                  'h-full rounded-full bg-primary transition-[width] duration-300 ease-out',
                  // A section that has not been reached should read as empty
                  // rather than as a hairline of colour.
                  fill === 0 && 'hidden',
                )}
                style={{ width: `${fill * 100}%` }}
              />
            </div>
          ))}
        </div>

        {total > 0 && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {answered} of {total} answered on this step
          </p>
        )}
      </div>
    </div>
  )
}
