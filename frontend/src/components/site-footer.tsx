import { Lock } from 'lucide-react'

/**
 * Carries the anonymity assurance on every screen, including every step of the
 * form.
 *
 * This is not decoration. Assurances of anonymity measurably increase
 * disclosure on sensitive items, and this instrument asks for salary, age and
 * gender identity — the promise is doing work for the data quality of those
 * questions, not only for the ethics of them. Repeating it where the sensitive
 * questions actually are is the point of putting it in the footer rather than
 * only on the consent screen.
 */
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border/60">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2">
          <Lock aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          <span>
            Anonymous. No account, no IP address, and no user agent is stored with your answers.
          </span>
        </p>
        <p>Results published as open data.</p>
      </div>
    </footer>
  )
}
