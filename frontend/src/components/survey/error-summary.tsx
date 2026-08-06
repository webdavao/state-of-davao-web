import { useEffect, useRef } from 'react'
import { AlertCircle } from 'lucide-react'

export interface SummarisedError {
  /** Question key — also the anchor, via the `q-<key>` id on each question. */
  key: string
  title: string
  message: string
}

/**
 * What needs attention, at the top of the step, with a link to each problem.
 *
 * `attempt` counts rejected submissions, and is the only thing that moves focus
 * here: keying on `errors` fires on every keystroke, since a failed step
 * revalidates on change.
 */
export function ErrorSummary({
  errors,
  attempt = 0,
}: {
  errors: SummarisedError[]
  attempt?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const announced = useRef(attempt)

  // Guarded on the counter rather than keyed on it: the errors can land a
  // render later, when there is still nothing to focus.
  useEffect(() => {
    if (!errors.length || announced.current === attempt) return
    announced.current = attempt
    ref.current?.focus()
  }, [attempt, errors])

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
                // A real anchor so it survives without JS, but the default jump
                // lands the question under the sticky progress bar.
                event.preventDefault()
                const target = document.getElementById(`q-${error.key}`)
                if (!target) return
                target.scrollIntoView({ behavior: 'smooth', block: 'center' })
                target.querySelector<HTMLElement>('input, textarea, button, [tabindex]')?.focus()
              }}
            >
              {error.title}
            </a>
            <span className="block text-muted-foreground">{error.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
