import type { ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'

import { Wordmark } from '@/components/brand/wordmark'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { ACTIVE_EDITION } from '@/content/edition'
import { ARCHIVE } from '@/content/site'
import { resultsEditionsQueryOptions, resultsKeys, useResultsEditions } from '@/hooks/use-results'
import { editionsQueryOptions, surveyKeys, useEditions } from '@/hooks/use-survey'
import type { EditionReleaseSummary } from '@/lib/results-schema'
import { formatPublishedDate, SITE_ORIGIN } from '@/lib/structured-data'
import type { EditionSummary } from '@/lib/survey-schema'

const EDITIONS_CANONICAL = `${SITE_ORIGIN}/editions`

export const Route = createFileRoute('/editions')({
  loader: async ({ context }) => {
    await Promise.allSettled([
      context.queryClient.prefetchQuery(editionsQueryOptions()),
      context.queryClient.prefetchQuery(resultsEditionsQueryOptions()),
    ])
    return {
      surveyEditions:
        context.queryClient.getQueryData<EditionSummary[]>(surveyKeys.editions()) ?? [],
      resultEditions:
        context.queryClient.getQueryData<EditionReleaseSummary[]>(resultsKeys.editions()) ?? [],
    }
  },
  head: () => ({
    meta: [
      { title: 'Editions — State of Davao Web' },
      { name: 'description', content: ARCHIVE.lead },
      { property: 'og:title', content: 'Editions — State of Davao Web' },
      { property: 'og:description', content: ARCHIVE.lead },
      { property: 'og:url', content: EDITIONS_CANONICAL },
      { name: 'twitter:title', content: 'Editions — State of Davao Web' },
      { name: 'twitter:description', content: ARCHIVE.lead },
    ],
    links: [{ rel: 'canonical', href: EDITIONS_CANONICAL }],
  }),
  component: EditionsPage,
})

interface ArchiveRow {
  edition: string
  title: string
  statusLabel: string
  fieldworkLabel: string
  publishedAt?: string
  verifiedResponses?: number
  latestVersion?: string
  isOpen: boolean
  isPublished: boolean
}

function mergeEditions(
  surveyEditions: EditionSummary[],
  resultEditions: EditionReleaseSummary[],
): ArchiveRow[] {
  const byEdition = new Map<string, ArchiveRow>()

  for (const item of surveyEditions) {
    byEdition.set(item.edition, {
      edition: item.edition,
      title: item.title,
      statusLabel:
        item.status === 'open'
          ? 'Open for responses'
          : item.status === 'closed'
            ? 'Preparing results'
            : 'Draft',
      fieldworkLabel: item.status === 'open' ? 'Currently collecting' : 'Fieldwork complete',
      isOpen: item.status === 'open',
      isPublished: false,
    })
  }

  for (const rel of resultEditions) {
    const existing = byEdition.get(rel.edition)
    byEdition.set(rel.edition, {
      edition: rel.edition,
      title: rel.title || existing?.title || `State of Davao Web ${rel.edition}`,
      statusLabel: existing?.isOpen ? 'Open · preview published' : 'Published',
      fieldworkLabel: rel.fieldworkLabel,
      publishedAt: rel.publishedAt,
      verifiedResponses: rel.verifiedResponses,
      latestVersion: rel.latestVersion,
      isOpen: existing?.isOpen ?? false,
      isPublished: true,
    })
  }

  return [...byEdition.values()].sort((a, b) => b.edition.localeCompare(a.edition))
}

function ReportLink({
  edition,
  children,
}: {
  edition: string
  children: ReactNode
}) {
  if (edition === ACTIVE_EDITION) {
    return <Link to="/2026">{children}</Link>
  }
  // Full-document navigation loads frozen reports/<year>/site/ with its own assets.
  return <a href={`/${encodeURIComponent(edition)}`}>{children}</a>
}

function DataLink({
  edition,
  children,
}: {
  edition: string
  children: ReactNode
}) {
  if (edition === ACTIVE_EDITION) {
    return <Link to="/2026/data">{children}</Link>
  }
  return <a href={`/${encodeURIComponent(edition)}/data`}>{children}</a>
}

function EditionsPage() {
  const surveyQuery = useEditions()
  const resultsQuery = useResultsEditions()

  const rows = mergeEditions(surveyQuery.data ?? [], resultsQuery.data ?? [])
  const loading = surveyQuery.isPending && resultsQuery.isPending

  return (
    <div className="bg-background text-foreground">
      <header className="bg-banner text-banner-foreground">
        <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
          <div className="flex h-15 items-center justify-between gap-4 border-b border-banner-foreground/12">
            <Link
              to="/"
              aria-label="State of Davao Web home"
              className="shrink-0 rounded-sm focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
            >
              <Wordmark className="h-7 sm:h-8" tone="deep" />
            </Link>
            <ThemeToggle onDark />
          </div>

          <div className="grid gap-3 py-10 sm:py-12">
            <h1 className="font-heading text-3xl font-semibold tracking-[-0.025em] text-banner-foreground sm:text-4xl">
              {ARCHIVE.title}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-banner-foreground/86">
              {ARCHIVE.lead}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading editions…</p>
        ) : rows.length === 0 ? (
          <p className="text-base text-muted-foreground">{ARCHIVE.empty}</p>
        ) : (
          <ul className="grid divide-y divide-border border-y border-border">
            {rows.map((row) => (
              <li
                key={row.edition}
                className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="grid gap-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-heading text-xl font-semibold text-foreground">
                      {row.title}
                    </h2>
                    <span className="text-xs font-medium text-primary">{row.statusLabel}</span>
                  </div>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    <span>{row.fieldworkLabel}</span>
                    {typeof row.verifiedResponses === 'number' && (
                      <span> · n = {row.verifiedResponses} verified responses</span>
                    )}
                    {row.latestVersion && <span> · {row.latestVersion}</span>}
                    {row.publishedAt && (
                      <span> · Published {formatPublishedDate(row.publishedAt)}</span>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  {row.isOpen && (
                    <Button asChild className="h-9 px-4">
                      <Link to="/survey" search={{ step: 0 }}>
                        Take the survey
                      </Link>
                    </Button>
                  )}
                  {row.isPublished ? (
                    <>
                      <Button
                        asChild
                        variant={row.isOpen ? 'outline' : 'default'}
                        className="h-9 px-4"
                      >
                        <ReportLink edition={row.edition}>Read report</ReportLink>
                      </Button>
                      <Button asChild variant="outline" className="h-9 px-4">
                        <DataLink edition={row.edition}>Open data</DataLink>
                      </Button>
                    </>
                  ) : (
                    !row.isOpen && (
                      <Button asChild variant="outline" className="h-9 px-4">
                        <ReportLink edition={row.edition}>Status</ReportLink>
                      </Button>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
