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
 * The segmented bar, sized to sit on the bottom edge of the navbar.
 *
 * One segment per section, so total length is legible without a percentage.
 */
export function SurveyProgress({ sections, index, answered, total }: SurveyProgressProps) {
  const { percent, fills } = stepProgress({
    sections: sections.length,
    index,
    answered,
    total,
  })
  const currentIndex = Math.min(Math.max(index, 0), sections.length - 1)

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-label={`Survey progress: step ${index + 1} of ${sections.length}`}
      className="flex h-1 w-full gap-px"
    >
      {fills.map((fill, i) => (
        <div key={sections[i]?.key ?? i} className="flex-1 overflow-hidden bg-banner-foreground/20">
          <div
            className={cn(
              'h-full transition-[width] duration-300 ease-out',
              // Gold marks where you are, mint what is behind you — the one
              // place in the form where the accent carries meaning.
              i === currentIndex ? 'bg-brand' : 'bg-banner-foreground/80',
            )}
            style={{ width: `${fill * 100}%` }}
          />
        </div>
      ))}
    </div>
  )
}
