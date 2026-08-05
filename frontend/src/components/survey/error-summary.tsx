import { useEffect, useRef } from 'react'
import { AlertCircle } from 'lucide-react'

export interface SummarisedError {
  /** Question key — also the anchor, via the `q-<key>` id on each question. */
  key: string
  title: string
  message: string
}

/**
 * The list of what needs attention, at the top of the step.
 *
 * The form used to scroll to the first invalid question and say nothing else,
 * which works if you can see the page. It leaves a screen-reader or
 * keyboard-only respondent with a step that silently refused to advance and no
 * map of why. Taking focus here, then offering one link per problem, is the
 * long-settled pattern for exactly this.
 */
export function ErrorSummary({ errors }: { errors: SummarisedError[] }) {
  const ref = useRef<HTMLDivElement>(null)

  // Focus moves on every failed attempt, not only the first: pressing Next
  // again and being bounced again is new information both times.
  useEffect(() => {
    if (errors.length) ref.current?.focus()
  }, [errors])

  if (!errors.length) return null

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-4 focus-visible:ring-3 focus-visible:ring-destructive/30 focus-visible:outline-none"
    >
      <p id="error-summary-title" className="flex items-center gap-2 font-medium text-destructive">
        <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
        {errors.length === 1
          ? 'One answer needs attention'
          : `${errors.length} answers need attention`}
      </p>
      <ul className="grid gap-1 pl-6 text-sm">
        {errors.map((error) => (
          <li key={error.key}>
            <a
              href={`#q-${error.key}`}
              className="font-medium text-destructive underline underline-offset-4"
              onClick={(event) => {
                // The href is a real anchor so it survives with JS disabled,
                // but the default jump lands the question under the sticky
                // progress bar. `scroll-mt` on the target plus a smooth scroll
                // puts it where it can actually be read.
                event.preventDefault()
                const target = document.getElementById(`q-${error.key}`)
                if (!target) return
                target.scrollIntoView({ behavior: 'smooth', block: 'center' })
                target.querySelector<HTMLElement>('input, textarea, button, [tabindex]')?.focus()
              }}
            >
              {error.title}
            </a>
            <span className="text-muted-foreground"> — {error.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
