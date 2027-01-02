import { Link } from '@tanstack/react-router'
import { Database, FlaskConical } from 'lucide-react'

import { Wordmark } from '@/components/brand/wordmark'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { ACTIVE_EDITION } from '@/content/edition'
import { REPORTS } from '@/content/site'
import type { EditionManifest, EditionReport } from '@/lib/results-schema'
import { formatPublishedDate } from '@/lib/structured-data'

function DataLink({
  edition,
  className,
  children,
}: {
  edition: string
  className?: string
  children: React.ReactNode
}) {
  if (edition === ACTIVE_EDITION) {
    return (
      <Link to="/2026/data" className={className}>
        {children}
      </Link>
    )
  }
  return (
    <a href={`/${encodeURIComponent(edition)}/data`} className={className}>
      {children}
    </a>
  )
}

export function ReportHero({
  report,
  manifest,
  edition,
  version,
  isHome = false,
}: {
  report: EditionReport
  manifest: EditionManifest
  edition: string
  version: string
  isHome?: boolean
}) {
  const isSynthetic = Boolean(report.isSyntheticDemo || manifest.isSyntheticDemo)
  const isActive = edition === ACTIVE_EDITION

  return (
    <>
      <header className="bg-banner text-banner-foreground">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="flex h-15 items-center justify-between gap-4 border-b border-banner-foreground/12">
            <div className="flex min-w-0 items-center gap-5">
              <Link
                to="/"
                aria-label="State of Davao Web home"
                className="shrink-0 rounded-sm focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
              >
                <Wordmark className="h-7 sm:h-8" tone="deep" />
              </Link>
              <nav aria-label="Primary" className="hidden items-center gap-5 text-sm sm:flex">
                <Link
                  to="/editions"
                  className="text-banner-foreground/80 transition-colors hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
                >
                  {REPORTS.archiveLabel}
                </Link>
                <DataLink
                  edition={edition}
                  className="text-banner-foreground/80 transition-colors hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
                >
                  Open data
                </DataLink>
              </nav>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/editions"
                className="rounded-sm px-2 py-1 text-xs font-medium text-banner-foreground/85 hover:text-banner-foreground sm:hidden"
              >
                Editions
              </Link>
              <ThemeToggle onDark />
            </div>
          </div>

          <div className="grid gap-6 py-10 sm:py-14">
            <div className="grid max-w-3xl gap-4">
              <h1 className="font-heading text-3xl font-semibold tracking-[-0.025em] text-balance text-banner-foreground sm:text-5xl sm:leading-[1.08]">
                {report.title}
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-banner-foreground/88 text-pretty sm:text-lg">
                {report.subtitle}
              </p>
            </div>

            <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-2.5 border-t border-banner-foreground/16 pt-5 text-sm">
              <div className="flex items-baseline gap-2">
                <dt className="text-banner-foreground/80">Fieldwork</dt>
                <dd className="font-medium text-banner-foreground tabular-nums">
                  {report.fieldworkLabel}
                </dd>
              </div>
              <div className="flex items-baseline gap-2">
                <dt className="text-banner-foreground/80">Verified responses</dt>
                <dd className="font-medium text-banner-foreground tabular-nums">
                  n = {report.verifiedResponses}
                </dd>
              </div>
              <div className="flex items-baseline gap-2">
                <dt className="text-banner-foreground/80">Release</dt>
                <dd className="font-medium text-banner-foreground tabular-nums">
                  {version} ({formatPublishedDate(report.publishedAt || manifest.publishedAt)})
                </dd>
              </div>
              <div className="flex items-baseline gap-2">
                <dt className="text-banner-foreground/80">License</dt>
                <dd>
                  <a
                    href={manifest.license.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-medium text-banner-foreground underline decoration-banner-foreground/45 underline-offset-4 hover:decoration-banner-foreground"
                  >
                    {manifest.license.name}
                  </a>
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                asChild
                className="h-10 bg-brand px-4 text-sm font-medium text-brand-foreground hover:bg-brand/90"
              >
                <DataLink edition={edition}>
                  <Database aria-hidden="true" className="size-4" />
                  {REPORTS.openDataLabel}
                </DataLink>
              </Button>
              <a
                href="#methodology-and-disclosure"
                className="inline-flex h-10 items-center rounded-lg border border-banner-foreground/24 px-4 text-sm font-medium text-banner-foreground transition-colors hover:bg-banner-foreground/10 focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
              >
                {REPORTS.methodologyLabel}
              </a>
              {isHome && (
                isActive ? (
                  <Link
                    to="/2026"
                    className="inline-flex h-10 items-center px-2 text-sm text-banner-foreground/82 underline decoration-banner-foreground/35 underline-offset-4 hover:text-banner-foreground hover:decoration-banner-foreground"
                  >
                    Permanent {edition} edition link
                  </Link>
                ) : (
                  <a
                    href={`/${encodeURIComponent(edition)}`}
                    className="inline-flex h-10 items-center px-2 text-sm text-banner-foreground/82 underline decoration-banner-foreground/35 underline-offset-4 hover:text-banner-foreground hover:decoration-banner-foreground"
                  >
                    Permanent {edition} edition link
                  </a>
                )
              )}
            </div>
          </div>
        </div>
      </header>

      {isSynthetic && (
        <div
          role="note"
          className="border-b border-brand/45 bg-brand/16 text-foreground"
        >
          <div className="mx-auto flex w-full max-w-6xl items-start gap-2.5 px-4 py-3 text-sm sm:px-6">
            <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground" />
            <p className="leading-snug">
              <strong className="font-semibold">Synthetic preview: </strong>
              {REPORTS.syntheticBanner}
            </p>
          </div>
        </div>
      )}

      <div className="border-b border-border bg-secondary/70">
        <div className="mx-auto w-full max-w-6xl px-4 py-3 sm:px-6">
          <p className="max-w-4xl text-sm leading-relaxed text-secondary-foreground/90">
            <strong className="font-semibold text-foreground">How to read these numbers: </strong>
            {report.optInCaveat || REPORTS.optInCaveat}
          </p>
        </div>
      </div>
    </>
  )
}
