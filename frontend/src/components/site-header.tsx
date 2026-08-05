import { Link } from '@tanstack/react-router'

import { ThemeToggle } from '@/components/theme-toggle'

/** Deliberately thin: on the survey it sits above a sticky progress bar. */
export function SiteHeader({ title }: { title?: string }) {
  return (
    <header className="border-b border-border/60">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4">
        <Link
          to="/"
          className="truncate rounded-sm font-heading text-sm font-semibold tracking-tight focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {title ?? 'State of Davao Web'}
        </Link>
        <ThemeToggle />
      </div>
    </header>
  )
}
