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
 * The deck's section rail, laid horizontally: a node per section on a track
 * that fills as you answer.
 *
 * The node is the brand's atom — a circle crossed by a bar — so the indicator
 * is made of the same shape as the wordmark and the durian's globe. The track
 * between nodes is what keeps a thirteen-question step from freezing: nodes
 * mark the sections, the fill marks progress inside the one you are on.
 *
 * It shows no counts. Progress feedback helps when it encourages and hurts
 * when it quantifies what is outstanding — and on an instrument where nearly
 * every question is optional, "0 of 12 answered" reads as a debt and
 * contradicts the line above it saying you may skip anything. The fill still
 * moves as answers land; only the number is gone.
 */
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
        className="relative flex items-center py-1"
      >
        {/* Insets by a node radius so the track starts and ends at the centres
            rather than sticking out past the first and last nodes. */}
        <span className="absolute inset-x-2 h-0.5 bg-banner-foreground/20" aria-hidden="true" />
        <span
          aria-hidden="true"
          className="absolute left-2 h-0.5 bg-brand transition-[width] duration-300 ease-out"
          style={{ width: `calc((100% - 1rem) * ${trackFill(fills, currentIndex)})` }}
        />

        <ol className="relative flex w-full list-none justify-between">
          {sections.map((section, i) => (
            <li key={section.key}>
              <Node state={i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'todo'} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

function Node({ state }: { state: 'done' | 'current' | 'todo' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-4 place-items-center rounded-full border-2 transition-colors',
        state === 'todo' && 'border-banner-foreground/30 bg-banner',
        state === 'done' && 'border-brand bg-brand',
        state === 'current' && 'border-brand bg-banner ring-4 ring-brand/25',
      )}
    >
      <span
        className={cn(
          'h-0.5 w-2 rounded-full',
          state === 'done' && 'bg-banner',
          state === 'current' && 'bg-brand',
          state === 'todo' && 'bg-transparent',
        )}
      />
    </span>
  )
}

/** How far along the whole rail the fill reaches, 0-1. */
function trackFill(fills: number[], currentIndex: number): number {
  if (fills.length < 2) return fills[0] ?? 0
  const gap = 1 / (fills.length - 1)
  return Math.min(1, currentIndex * gap + (fills[currentIndex] ?? 0) * gap)
}
