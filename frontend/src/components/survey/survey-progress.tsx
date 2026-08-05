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

/** One segment per section, so total length is legible without a percentage. */
export function SurveyProgress({ sections, index, answered, total }: SurveyProgressProps) {
  const { percent, fills } = stepProgress({
    sections: sections.length,
    index,
    answered,
    total,
  })
  const current = sections[Math.min(Math.max(index, 0), sections.length - 1)]

  return (
    // Opaque, not frosted: questions scrolling visibly under the bar read as a
    // rendering fault.
    <div className="sticky top-0 z-30 -mx-4 border-b border-border/60 bg-background px-4 py-3">
      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          {/* One string: the browser tests wait on it to know a step changed. */}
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
                  // Otherwise an unreached section shows a hairline of colour.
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
