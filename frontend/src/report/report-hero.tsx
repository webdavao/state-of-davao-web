import { Link } from '@tanstack/react-router'
import { Database, FlaskConical } from 'lucide-react'

import { Wordmark } from '@/components/brand/wordmark'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { ACTIVE_EDITION } from '@/content/edition'
import { REPORTS } from '@/content/site'
import type { EditionManifest, EditionReport } from '@/lib/results-schema'
import { formatPublishedDate } from '@/lib/structured-data'
import { cn } from '@/lib/utils'

const MAX_PLATE_PIPS = 400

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

function getPlateGrid(count: number): { cols: number; pipClass: string; gapClass: string } {
  if (count <= 4) {
    return { cols: Math.max(count, 1), pipClass: 'size-6 sm:size-7', gapClass: 'gap-3.5' }
  }
  if (count <= 9) {
    return { cols: 3, pipClass: 'size-5 sm:size-6', gapClass: 'gap-3.5' }
  }
  if (count <= 16) {
    return { cols: 4, pipClass: 'size-4 sm:size-5', gapClass: 'gap-3.5 sm:gap-4' }
  }
  if (count <= 20) {
    return { cols: 5, pipClass: 'size-4 sm:size-4.5', gapClass: 'gap-3' }
  }
  if (count <= 24) {
    return { cols: 6, pipClass: 'size-3.5 sm:size-4', gapClass: 'gap-2.5 sm:gap-3' }
  }
  if (count <= 36) {
    return { cols: 6, pipClass: 'size-3 sm:size-3.5', gapClass: 'gap-2.5' }
  }
  if (count <= 64) {
    return { cols: 8, pipClass: 'size-2.5 sm:size-3', gapClass: 'gap-2' }
  }
  if (count <= 80) {
    return { cols: 10, pipClass: 'size-2.5', gapClass: 'gap-1.5 sm:gap-2' }
  }
  if (count <= 160) {
    return { cols: 14, pipClass: 'size-2', gapClass: 'gap-1.5' }
  }
  return { cols: 20, pipClass: 'size-1.5', gapClass: 'gap-1' }
}

function SpecimenPlate({ count }: { count: number }) {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0
  const renderedCount = Math.min(safeCount, MAX_PLATE_PIPS)
  const isTruncated = safeCount > MAX_PLATE_PIPS
  const { cols, pipClass, gapClass } = getPlateGrid(renderedCount)

  return (
    <div
      aria-hidden="true"
      className="relative flex flex-col overflow-hidden border border-banner-foreground/22 bg-banner-foreground/[0.03]"
    >
      <div className="specimen-plate-grid relative flex min-h-[14.5rem] flex-1 items-center justify-center p-7 sm:min-h-[17.5rem] sm:p-9">
        <img
          src="/brand/rays.png"
          alt=""
          className="pointer-events-none absolute inset-0 size-full object-cover object-center opacity-[0.11]"
        />
        {renderedCount > 0 ? (
          <div
            className={cn('relative z-10 grid place-items-center', gapClass)}
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, auto))` }}
          >
            {Array.from({ length: renderedCount }, (_, index) => (
              <span
                key={index}
                className={cn('block rounded-[2px] bg-banner-foreground/92', pipClass)}
              />
            ))}
          </div>
        ) : (
          <p className="relative z-10 text-xs text-banner-foreground/78">
            No verified responses yet.
          </p>
        )}
      </div>

      <div className="relative z-10 flex items-baseline justify-between gap-3 border-t border-banner-foreground/18 bg-banner/90 px-4 py-3 text-xs text-banner-foreground/82">
        <span>
          {isTruncated
            ? `First ${MAX_PLATE_PIPS} marks shown.`
            : 'One mark per verified response.'}
        </span>
        <span className="shrink-0 font-medium text-banner-foreground tabular-nums">
          n = {safeCount}
        </span>
      </div>
    </div>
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
          <div className="flex h-16 items-center justify-between gap-4 border-b border-banner-foreground/16">
            <div className="flex min-w-0 items-center gap-6">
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
                  className="text-banner-foreground/82 transition-colors hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
                >
                  {REPORTS.archiveLabel}
                </Link>
                <DataLink
                  edition={edition}
                  className="text-banner-foreground/82 transition-colors hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
                >
                  Open data
                </DataLink>
              </nav>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/editions"
                className="rounded-sm px-2 py-1 text-xs font-medium text-banner-foreground/88 hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none sm:hidden"
              >
                Editions
              </Link>
              <ThemeToggle onDark />
            </div>
          </div>

          <div className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1.35fr)_minmax(17rem,0.85fr)] lg:gap-14 lg:py-20">
            <div className="grid gap-6">
              <h1 className="font-heading text-[clamp(2.75rem,6vw,4.75rem)] leading-[1.02] font-medium tracking-[-0.03em] text-balance text-banner-foreground">
                {report.title}
              </h1>
              <p className="font-editorial max-w-[46ch] text-lg leading-[1.4] tracking-[-0.01em] text-banner-foreground/88 text-pretty sm:text-[1.375rem] lg:max-w-[38ch]">
                {report.subtitle}
              </p>

              <div className="flex flex-col items-stretch gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  asChild
                  className="h-11 w-full justify-center rounded-md bg-brand px-5 text-sm font-medium text-brand-foreground hover:bg-brand/92 focus-visible:border-banner-foreground focus-visible:ring-banner-foreground/60 sm:w-auto"
                >
                  <DataLink edition={edition}>
                    <Database aria-hidden="true" className="size-4" />
                    {REPORTS.openDataLabel}
                  </DataLink>
                </Button>
                <a
                  href="#editors-note"
                  className="inline-flex h-11 w-full items-center justify-center rounded-md border border-banner-foreground/28 px-5 text-sm font-medium text-banner-foreground transition-colors hover:bg-banner-foreground/10 focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none sm:w-auto"
                >
                  Read Editor&apos;s note
                </a>
                {isHome &&
                  (isActive ? (
                    <Link
                      to="/2026"
                      className="inline-flex h-10 items-center justify-center rounded-sm px-1 text-sm text-banner-foreground/84 underline decoration-banner-foreground/40 underline-offset-4 hover:text-banner-foreground hover:decoration-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none sm:justify-start"
                    >
                      Permanent {edition} edition link
                    </Link>
                  ) : (
                    <a
                      href={`/${encodeURIComponent(edition)}`}
                      className="inline-flex h-10 items-center justify-center rounded-sm px-1 text-sm text-banner-foreground/84 underline decoration-banner-foreground/40 underline-offset-4 hover:text-banner-foreground hover:decoration-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none sm:justify-start"
                    >
                      Permanent {edition} edition link
                    </a>
                  ))}
              </div>
            </div>

            <div className="w-full lg:justify-self-end">
              <SpecimenPlate count={report.verifiedResponses} />
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-banner-foreground/16 py-5 text-sm sm:grid-cols-4">
            <div className="grid gap-0.5">
              <dt className="text-xs text-banner-foreground/78">Fieldwork</dt>
              <dd className="font-medium text-banner-foreground tabular-nums">
                {report.fieldworkLabel}
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-xs text-banner-foreground/78">Verified responses</dt>
              <dd className="font-medium text-banner-foreground tabular-nums">
                n = {report.verifiedResponses}
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-xs text-banner-foreground/78">Release</dt>
              <dd className="font-medium text-banner-foreground tabular-nums">
                {version} ({formatPublishedDate(report.publishedAt || manifest.publishedAt)})
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-xs text-banner-foreground/78">License</dt>
              <dd>
                <a
                  href={manifest.license.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="rounded-sm font-medium text-banner-foreground underline decoration-banner-foreground/45 underline-offset-4 hover:decoration-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
                >
                  {manifest.license.name}
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </header>

      {isSynthetic && (
        <div role="note" className="border-b border-brand/50 bg-brand/16 text-foreground">
          <div className="mx-auto flex w-full max-w-6xl items-start gap-2.5 px-4 py-3 text-sm sm:px-6">
            <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground" />
            <p className="leading-snug">
              <strong className="font-semibold">Synthetic preview: </strong>
              {REPORTS.syntheticBanner}
            </p>
          </div>
        </div>
      )}
    </>
  )
}
