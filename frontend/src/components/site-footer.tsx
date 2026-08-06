import { Lock } from 'lucide-react'

import { WebDavaoLogo } from '@/components/brand/wordmark'
import { CREDIT } from '@/content/site'

/**
 * Carries the anonymity assurance on every screen, including every step of the
 * form — it is doing work for the salary, age and gender answers, which is
 * where it needs to be visible rather than only on the consent page.
 */
export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border/60">
      <div className="mx-auto grid w-full max-w-5xl gap-5 px-4 py-7">
        <div className="grid gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">{CREDIT.lead}</span>
            <a
              href={CREDIT.url}
              target="_blank"
              rel="noreferrer noopener"
              className="rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <WebDavaoLogo className="h-6" />
            </a>
          </div>
          <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">
            {CREDIT.about}
          </p>
        </div>

        <div className="flex flex-col gap-2 border-t border-border/60 pt-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <Lock aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            <span>
              Anonymous. No account, no IP address, and no user agent is stored with your answers.
            </span>
          </p>
          <div className="grid gap-1 sm:text-right">
            <p>Results published as open data.</p>
            <p>Your progress is saved in this browser only.</p>
          </div>
        </div>
      </div>
    </footer>
  )
}
