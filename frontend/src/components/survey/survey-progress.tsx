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
  const currentIndex = Math.min(Math.max(index, 0), sections.length - 1)
  const current = sections[currentIndex]

  return (
    // Opaque, not frosted: questions scrolling visibly under the bar read as a
    // rendering fault. The hairline separates it from the header, which is the
    // same green in dark mode.
    <div className="sticky top-0 z-30 -mx-4 border-b border-banner-foreground/15 bg-banner px-4 py-3 text-banner-foreground">
      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          {/* One string: the browser tests wait on it to know a step changed. */}
          <span className="shrink-0 font-heading font-bold tabular-nums">
            Step {index + 1} of {sections.length}
          </span>
          <span className="truncate text-banner-foreground/70">{current?.title}</span>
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
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-banner-foreground/20"
            >
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-300 ease-out',
                  // Gold marks where you are, mint what is behind you — the one
                  // place in the form where the accent carries meaning.
                  i === currentIndex ? 'bg-brand' : 'bg-banner-foreground/85',
                  // Otherwise an unreached section shows a hairline of colour.
                  fill === 0 && 'hidden',
                )}
                style={{ width: `${fill * 100}%` }}
              />
            </div>
          ))}
        </div>

        {total > 0 && (
          <p className="text-xs text-banner-foreground/70 tabular-nums">
            {answered} of {total} answered on this step
          </p>
        )}
      </div>
    </div>
  )
}
