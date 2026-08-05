import { Lock } from 'lucide-react'

/**
 * Repeats the anonymity assurance on every step, not only at consent — it is
 * doing work for the salary, age and gender answers, which is where it needs
 * to be visible.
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
