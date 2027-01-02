import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { Download, FileText, FlaskConical } from 'lucide-react'

import { Wordmark } from '@/components/brand/wordmark'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { ACTIVE_EDITION } from '@/content/edition'
import { REPORTS } from '@/content/site'
import {
  editionReleaseQueryOptions,
  resultsKeys,
  useEditionRelease,
} from '@/hooks/use-results'
import { editionsQueryOptions, surveyKeys } from '@/hooks/use-survey'
import type { EditionReleasePayload } from '@/lib/results-schema'
import {
  buildDatasetJsonLd,
  dataDownloadUrl,
  formatBytes,
  formatPublishedDate,
  SITE_ORIGIN,
} from '@/lib/structured-data'
import type { EditionSummary } from '@/lib/survey-schema'
import { cn } from '@/lib/utils'
import { ReportPending } from '@/report/report-pending'
import '@/report/report.css'

interface DataSearch {
  version?: string
}

const DATA_CANONICAL = `${SITE_ORIGIN}/${ACTIVE_EDITION}/data`

export const Route = createFileRoute('/2026/data')({
  validateSearch: (search: Record<string, unknown>): DataSearch => {
    const raw = typeof search.version === 'string' ? search.version.trim() : ''
    return /^v\d+$/.test(raw) ? { version: raw } : {}
  },
  loaderDeps: ({ search }) => ({ version: search.version }),
  loader: async ({ context, deps }) => {
    await Promise.allSettled([
      context.queryClient.prefetchQuery(editionReleaseQueryOptions(ACTIVE_EDITION, deps.version)),
      context.queryClient.prefetchQuery(editionsQueryOptions()),
    ])

    const release =
      context.queryClient.getQueryData<EditionReleasePayload>(
        resultsKeys.release(ACTIVE_EDITION, deps.version),
      ) ?? null
    const editions =
      context.queryClient.getQueryData<EditionSummary[]>(surveyKeys.editions()) ?? []
    const editionSummary = editions.find((item) => item.edition === ACTIVE_EDITION) ?? null

    if (!release && !editionSummary) {
      throw notFound()
    }

    return { requestedVersion: deps.version, release, editionSummary }
  },
  head: ({ loaderData }) => {
    const release = loaderData?.release
    const title = `Open Data — State of Davao Web ${ACTIVE_EDITION}`
    const description = `Immutable aggregate CSV/JSON downloads, codebook, SHA-256 checksums, and disclosure report for State of Davao Web ${ACTIVE_EDITION}.`

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: DATA_CANONICAL },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: DATA_CANONICAL }],
      ...(release
        ? {
            scripts: [
              {
                type: 'application/ld+json',
                children: JSON.stringify(buildDatasetJsonLd(release)),
              },
            ],
          }
        : {}),
    }
  },
  component: Data2026Page,
})

function Data2026Page() {
  const { version: requestedVersion } = Route.useSearch()
  const loaderData = Route.useLoaderData()
  const releaseQuery = useEditionRelease(ACTIVE_EDITION, requestedVersion)
  const release = releaseQuery.data ?? loaderData.release

  if (!release) {
    return (
      <ReportPending
        edition={ACTIVE_EDITION}
        title={loaderData.editionSummary?.title}
        surveyStatus={loaderData.editionSummary?.status}
      />
    )
  }

  const { manifest, versions, latestVersion } = release
  const activeVersion = manifest.version || requestedVersion || latestVersion
  const isSynthetic = Boolean(manifest.isSyntheticDemo || release.report.isSyntheticDemo)

  const citationExample = `webDavao (${manifest.publishedAt.slice(0, 4) || ACTIVE_EDITION}). ${manifest.title} — Open Aggregate Data (${activeVersion}). ${manifest.license.name}. ${DATA_CANONICAL}`

  return (
    <div data-report-edition="2026" className="min-h-screen bg-background text-foreground">
      <header className="bg-banner text-banner-foreground">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
          <div className="flex h-16 items-center justify-between gap-4 border-b border-banner-foreground/16">
            <div className="flex items-center gap-6">
              <Link
                to="/"
                aria-label="State of Davao Web home"
                className="shrink-0 rounded-sm focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
              >
                <Wordmark className="h-7 sm:h-8" tone="deep" />
              </Link>
              <nav aria-label="Primary" className="hidden items-center gap-5 text-sm sm:flex">
                <Link
                  to="/2026"
                  className="rounded-sm text-banner-foreground/82 transition-colors hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
                >
                  {ACTIVE_EDITION} report
                </Link>
                <Link
                  to="/editions"
                  className="rounded-sm text-banner-foreground/82 transition-colors hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
                >
                  All editions
                </Link>
              </nav>
            </div>
            <ThemeToggle onDark />
          </div>

          <div className="grid gap-5 py-12 sm:py-14">
            <h1 className="font-heading text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.06] font-medium tracking-[-0.025em] text-balance text-banner-foreground">
              {manifest.title} — Open Data
            </h1>
            <p className="font-editorial max-w-[46ch] text-lg leading-[1.45] text-banner-foreground/86">
              Immutable one-way aggregate tables, codebook, and disclosure documentation. No
              individual-level records are ever published.
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-banner-foreground/16 pt-4 text-sm text-banner-foreground/82 tabular-nums">
              <span>Version {activeVersion}</span>
              <span>Published {formatPublishedDate(manifest.publishedAt)}</span>
              <span>n = {manifest.verifiedResponses} verified responses</span>
              <span>k = {manifest.kThreshold} small-cell floor</span>
              <a
                href={manifest.license.url}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-sm text-banner-foreground underline decoration-banner-foreground/45 underline-offset-4 hover:decoration-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
              >
                {manifest.license.name}
              </a>
            </div>
          </div>
        </div>
      </header>

      {isSynthetic && (
        <div role="note" className="border-b border-brand/45 bg-brand/16 text-foreground">
          <div className="mx-auto flex w-full max-w-5xl items-start gap-2.5 px-4 py-3 text-sm sm:px-6">
            <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p className="leading-snug">
              <strong className="font-semibold">Synthetic preview: </strong>
              {REPORTS.syntheticBanner}
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto grid w-full max-w-5xl gap-12 px-4 py-10 sm:px-6 sm:py-14">
        {/* Version switcher + direct links */}
        <section aria-labelledby="bundle-version" className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="bundle-version" className="mr-2 font-heading text-base font-semibold">
              Release version
            </h2>
            {versions.map((ver) => {
              const selected = ver === activeVersion
              return (
                <Link
                  key={ver}
                  to="/2026/data"
                  search={ver === latestVersion ? {} : { version: ver }}
                  aria-current={selected ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-8 items-center rounded-md border px-3 text-sm font-medium transition-colors tabular-nums',
                    selected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground hover:bg-muted',
                  )}
                >
                  {ver}
                  {ver === latestVersion ? ' (latest)' : ''}
                </Link>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Button asChild variant="outline" className="h-9 px-3.5">
              <Link to="/2026">Back to report</Link>
            </Button>
            <Button asChild variant="outline" className="h-9 px-3.5">
              <a href={`/${encodeURIComponent(ACTIVE_EDITION)}/report.md`}>
                <FileText aria-hidden="true" className="size-4" />
                report.md
              </a>
            </Button>
            <Button asChild variant="ghost" className="h-9 px-3 text-muted-foreground hover:text-foreground">
              <a href="/llms.txt">llms.txt</a>
            </Button>
          </div>
        </section>

        {/* Download files & SHA-256 checksums */}
        <section aria-labelledby="files-heading" className="grid gap-4">
          <div className="grid gap-1">
            <h2 id="files-heading" className="font-heading text-2xl font-semibold tracking-[-0.015em]">
              Files & SHA-256 checksums
            </h2>
            <p className="text-sm text-muted-foreground">
              Immutable URLs pin{' '}
              <code className="font-mono text-xs text-foreground">
                /data/{ACTIVE_EDITION}/{activeVersion}/
              </code>
              . Automated consumers can also track{' '}
              <code className="font-mono text-xs text-foreground">
                /data/{ACTIVE_EDITION}/latest/
              </code>
              .
            </p>
          </div>

          <div className="overflow-x-auto rounded-md border border-border bg-card">
            <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
              <caption className="sr-only">
                Release files, formats, sizes, SHA-256 checksums, and downloads for version {activeVersion}
              </caption>
              <thead>
                <tr className="border-b border-border bg-muted text-xs font-medium text-muted-foreground">
                  <th scope="col" className="px-4 py-3">
                    File
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Format
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Size
                  </th>
                  <th scope="col" className="px-4 py-3">
                    SHA-256
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Download
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/80">
                {manifest.files.map((file) => {
                  const versionedHref =
                    file.url ?? dataDownloadUrl(ACTIVE_EDITION, activeVersion, file.name)
                  return (
                    <tr key={file.name}>
                      <th scope="row" className="px-4 py-3 font-normal align-top">
                        <div className="font-mono text-xs font-medium text-foreground">
                          {file.name}
                        </div>
                        <div className="mt-0.5 max-w-xs text-xs text-muted-foreground">
                          {file.description}
                        </div>
                      </th>
                      <td className="px-4 py-3 align-top text-xs text-muted-foreground">
                        {file.format}
                      </td>
                      <td className="px-4 py-3 text-right align-top text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatBytes(file.sizeBytes)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <code className="block max-w-[16rem] font-mono text-[11px] break-all text-muted-foreground">
                          {file.sha256}
                        </code>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-3">
                          <a href={versionedHref} download={file.name}>
                            <Download aria-hidden="true" className="size-3.5" />
                            Get
                          </a>
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Reproducibility & schema cohorts */}
        <section aria-labelledby="repro-heading" className="grid gap-5">
          <h2 id="repro-heading" className="font-heading text-2xl font-semibold tracking-[-0.015em]">
            Reproducibility metadata
          </h2>

          <dl className="grid gap-x-8 gap-y-4 border-y border-border py-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Fieldwork window</dt>
              <dd className="mt-0.5 font-medium text-foreground">{manifest.fieldworkLabel}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Small-cell floor</dt>
              <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                k = {manifest.kThreshold} (complementary suppression)
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Record-level CSV</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {manifest.recordLevelPublished ? 'Published' : 'Not published (aggregate only)'}
              </dd>
            </div>
            {typeof manifest.aggregateRows === 'number' && (
              <div>
                <dt className="text-xs text-muted-foreground">Aggregate rows</dt>
                <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                  {manifest.aggregateRows} rows ({manifest.suppressedCells ?? 0} suppressed)
                </dd>
              </div>
            )}
            {manifest.exportCommit && (
              <div>
                <dt className="text-xs text-muted-foreground">Export commit</dt>
                <dd className="mt-0.5 font-mono text-xs text-foreground">
                  {manifest.exportCommit}
                </dd>
              </div>
            )}
            {manifest.shuffleSeed && (
              <div>
                <dt className="text-xs text-muted-foreground">Shuffle seed</dt>
                <dd className="mt-0.5 font-mono text-xs text-foreground">
                  {manifest.shuffleSeed}
                </dd>
              </div>
            )}
          </dl>

          {manifest.schemaCohorts && manifest.schemaCohorts.length > 0 && (
            <div className="grid gap-3">
              <h3 className="font-heading text-lg font-semibold">Schema revision cohorts</h3>
              <div className="overflow-x-auto rounded-md border border-border bg-card">
                <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
                  <caption className="sr-only">
                    Schema revision cohorts served during fieldwork for {ACTIVE_EDITION}
                  </caption>
                  <thead>
                    <tr className="border-b border-border bg-muted text-xs font-medium text-muted-foreground">
                      <th scope="col" className="px-4 py-2.5">
                        Cohort
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Window
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right">
                        Responses
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Schema hash
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/80">
                    {manifest.schemaCohorts.map((cohort) => (
                      <tr key={cohort.schemaHash}>
                        <th scope="row" className="px-4 py-3 font-normal align-top">
                          <div className="font-medium text-foreground">{cohort.label}</div>
                          {cohort.notes && (
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {cohort.notes}
                            </div>
                          )}
                        </th>
                        <td className="px-4 py-3 align-top text-xs text-muted-foreground">
                          {cohort.fieldworkWindow}
                        </td>
                        <td className="px-4 py-3 text-right align-top text-foreground tabular-nums">
                          {cohort.responses}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <code className="font-mono text-[11px] text-muted-foreground">
                            {cohort.schemaHash.slice(0, 16)}…
                          </code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Citation & license */}
        <section aria-labelledby="citation-heading" className="grid gap-3">
          <h2 id="citation-heading" className="font-heading text-2xl font-semibold tracking-[-0.015em]">
            License & citation
          </h2>
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            This aggregate release is published under{' '}
            <a
              href={manifest.license.url}
              target="_blank"
              rel="noreferrer noopener"
              className="font-medium text-foreground underline underline-offset-4"
            >
              {manifest.license.name}
            </a>
            . You may copy, adapt, and republish these aggregate tables with attribution to
            webDavao and a link to this edition.
          </p>
          <pre className="overflow-x-auto rounded-md border border-border bg-muted px-4 py-3 font-mono text-xs leading-relaxed text-foreground">
            {citationExample}
          </pre>
        </section>

        {/* Changelog */}
        {manifest.changelog.length > 0 && (
          <section aria-labelledby="changelog-heading" className="grid gap-3">
            <h2 id="changelog-heading" className="font-heading text-2xl font-semibold tracking-[-0.015em]">
              Version & errata log
            </h2>
            <ul className="grid divide-y divide-border rounded-md border border-border bg-card">
              {manifest.changelog.map((entry) => (
                <li key={entry.version} className="grid gap-1 px-5 py-4 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium text-foreground">Version {entry.version}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatPublishedDate(entry.date)}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{entry.summary}</p>
                  {entry.errata && entry.errata.length > 0 && (
                    <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
                      {entry.errata.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
