import { Link } from '@tanstack/react-router'

import { Wordmark } from '@/components/brand/wordmark'
import { ThemeToggle } from '@/components/theme-toggle'

/** Deliberately thin: on the survey it sits above a sticky progress bar. */
export function SiteHeader() {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4">
        <Link
          to="/"
          aria-label="webDavao home"
          className="flex items-center gap-2.5 rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Wordmark className="h-5" />
          <span className="hidden text-sm text-muted-foreground sm:inline">
            <span className="mr-2.5 text-border">/</span>
            State of Davao Web
          </span>
        </Link>
        <ThemeToggle />
      </div>
    </header>
  )
}
