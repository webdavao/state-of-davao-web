import { Link } from '@tanstack/react-router'
import { Database, FileText, Share2 } from 'lucide-react'

import { ShareDialog } from '@/components/share/share-dialog'
import { Button } from '@/components/ui/button'
import { ACTIVE_EDITION } from '@/content/edition'
import { CREDIT } from '@/content/site'
import type { EditionReleasePayload } from '@/lib/results-schema'
import { formatPublishedDate } from '@/lib/structured-data'
import { DataQuestion } from '@/report/data-question'
import { NotifyForm } from '@/report/notify-form'
import { ReportHero } from '@/report/report-hero'
import { ReportToc } from '@/report/report-toc'
import './report.css'

interface ReportViewProps {
  payload: EditionReleasePayload
  isHome?: boolean
}

function TakeawaysBlock({
  takeaways,
  commitments,
}: {
  takeaways: EditionReleasePayload['report']['takeaways']
  commitments: EditionReleasePayload['report']['commitments']
}) {
  return (
    <div className="grid gap-10">
      {takeaways.length > 0 && (
        <ul className="grid divide-y divide-border border-b border-border">
          {takeaways.map((takeaway) => (
            <li key={takeaway.id} className="grid gap-1.5 py-5 first:pt-1">
              <h3 className="font-heading text-lg font-semibold text-foreground">
                {takeaway.finding}
              </h3>
              {takeaway.basis && (
                <p className="max-w-prose text-sm leading-relaxed text-muted-foreground tabular-nums">
                  {takeaway.basis}
                </p>
              )}
              {(takeaway.action || takeaway.sectionId) && (
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-1 text-sm">
                  {takeaway.action ? (
                    <p className="text-foreground/90">
                      <strong className="font-medium">Action: </strong>
                      {takeaway.action}
                    </p>
                  ) : (
                    <span />
                  )}
                  {takeaway.sectionId && (
                    <a
                      href={`#${takeaway.sectionId}`}
                      className="shrink-0 text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                    >
                      View data
                    </a>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {commitments.length > 0 && (
        <div className="grid gap-4">
          <h3 className="font-heading text-xl font-semibold text-foreground">
            What webDavao is doing next
          </h3>
          <dl className="grid divide-y divide-border rounded-xl border border-border bg-card">
            {commitments.map((commitment) => (
              <div
                key={commitment.title}
                className="grid gap-1 px-5 py-4 sm:grid-cols-[12rem_1fr] sm:gap-4"
              >
                <dt className="font-medium text-foreground">
                  {commitment.title}
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground tabular-nums">
                    {commitment.timeline}
                  </span>
                </dt>
                <dd className="text-sm leading-relaxed text-muted-foreground">
                  {commitment.detail}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  )
}

function MethodologyBlock({
  report,
  manifest,
  edition,
}: {
  report: EditionReleasePayload['report']
  manifest: EditionReleasePayload['manifest']
  edition: string
}) {
  return (
    <div className="grid gap-8">
      {report.methodologySummary.length > 0 && (
        <div className="grid gap-3">
          <h3 className="font-heading text-lg font-semibold text-foreground">
            How data was collected
          </h3>
          <ul className="grid list-disc gap-2.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            {report.methodologySummary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {report.disclosureSummary.length > 0 && (
        <div className="grid gap-3">
          <h3 className="font-heading text-lg font-semibold text-foreground">
            Privacy & disclosure controls
          </h3>
          <ul className="grid list-disc gap-2.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            {report.disclosureSummary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {report.limitations.length > 0 && (
        <div className="grid gap-3">
          <h3 className="font-heading text-lg font-semibold text-foreground">
            Key limitations
          </h3>
          <ul className="grid list-disc gap-2.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            {report.limitations.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {manifest.changelog.length > 0 && (
        <div className="grid gap-3">
          <h3 className="font-heading text-lg font-semibold text-foreground">
            Release & errata log
          </h3>
          <ul className="grid divide-y divide-border rounded-xl border border-border bg-card">
            {manifest.changelog.map((entry) => (
              <li key={entry.version} className="grid gap-1 px-5 py-3.5 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium text-foreground">
                    Version {entry.version}
                  </span>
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
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button asChild className="h-10 px-4">
          {edition === ACTIVE_EDITION ? (
            <Link to="/2026/data">
              <Database aria-hidden="true" className="size-4" />
              Browse files & SHA-256 checksums
            </Link>
          ) : (
            <a href={`/${encodeURIComponent(edition)}/data`}>
              <Database aria-hidden="true" className="size-4" />
              Browse files & SHA-256 checksums
            </a>
          )}
        </Button>
        <Button asChild variant="outline" className="h-10 px-4">
          <a href={`/${encodeURIComponent(edition)}/report.md`}>
            <FileText aria-hidden="true" className="size-4" />
            Plain Markdown report
          </a>
        </Button>
      </div>
    </div>
  )
}

export function ReportView({ payload, isHome = false }: ReportViewProps) {
  const { edition, latestVersion, manifest, report } = payload
  const version = manifest.version || latestVersion
  const nextEdition = String(Number(edition) + 1 || 2027)
  const hasTakeawaysChapter = report.chapters.some((c) => c.id === 'key-takeaways')
  const hasMethodologyChapter = report.chapters.some(
    (c) => c.id === 'methodology-and-disclosure',
  )
  const showFallbackTakeaways =
    !hasTakeawaysChapter && (report.takeaways.length > 0 || report.commitments.length > 0)
  const showFallbackMethodology = !hasMethodologyChapter

  const tocChapters = [
    ...(showFallbackTakeaways
      ? [{ id: 'key-takeaways', title: 'Key takeaways', lead: '', sections: [] }]
      : []),
    ...report.chapters,
    ...(showFallbackMethodology
      ? [
          {
            id: 'methodology-and-disclosure',
            title: 'Methodology & disclosure',
            lead: '',
            sections: [],
          },
        ]
      : []),
  ]

  return (
    <div data-report-edition="2026" className="bg-background text-foreground">
      <ReportHero
        report={report}
        manifest={manifest}
        edition={edition}
        version={version}
        isHome={isHome}
      />

      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-14">
          <ReportToc chapters={tocChapters} edition={edition} />

          <div className="grid max-w-3xl min-w-0 gap-16">
            {showFallbackTakeaways && (
              <section
                id="key-takeaways"
                aria-labelledby="key-takeaways-heading"
                className="scroll-mt-20 grid gap-6"
              >
                <header className="grid gap-2.5 border-b border-border pb-5">
                  <h2
                    id="key-takeaways-heading"
                    className="font-heading text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-3xl"
                  >
                    Key takeaways
                  </h2>
                </header>
                <TakeawaysBlock takeaways={report.takeaways} commitments={report.commitments} />
              </section>
            )}

            {report.chapters.map((chapter) => {
              const isTakeaways = chapter.id === 'key-takeaways'
              const isMethodology = chapter.id === 'methodology-and-disclosure'

              return (
                <section
                  key={chapter.id}
                  id={chapter.id}
                  aria-labelledby={`${chapter.id}-heading`}
                  className="scroll-mt-20 grid gap-6"
                >
                  <header className="grid gap-2.5 border-b border-border pb-5">
                    <h2
                      id={`${chapter.id}-heading`}
                      className="font-heading text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-3xl"
                    >
                      {chapter.title}
                    </h2>
                    <p className="max-w-prose text-base leading-relaxed text-muted-foreground">
                      {chapter.lead}
                    </p>
                  </header>

                  {isTakeaways && (
                    <TakeawaysBlock takeaways={report.takeaways} commitments={report.commitments} />
                  )}

                  {chapter.sections.length > 0 && (
                    <div className="grid gap-10">
                      {chapter.sections.map((section) => (
                        <DataQuestion
                          key={section.id}
                          section={section}
                          edition={edition}
                          reportTitle={report.title}
                          fieldworkLabel={report.fieldworkLabel}
                          kThreshold={report.kThreshold}
                        />
                      ))}
                    </div>
                  )}

                  {isMethodology && (
                    <MethodologyBlock report={report} manifest={manifest} edition={edition} />
                  )}
                </section>
              )
            })}

            {showFallbackMethodology && (
              <section
                id="methodology-and-disclosure"
                aria-labelledby="methodology-and-disclosure-heading"
                className="scroll-mt-20 grid gap-6"
              >
                <header className="grid gap-2.5 border-b border-border pb-5">
                  <h2
                    id="methodology-and-disclosure-heading"
                    className="font-heading text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-3xl"
                  >
                    Methodology & disclosure
                  </h2>
                </header>
                <MethodologyBlock report={report} manifest={manifest} edition={edition} />
              </section>
            )}

            <div id="next-edition" className="scroll-mt-20 grid gap-6 border-t border-border pt-10">
              <NotifyForm edition={nextEdition} />

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-sm">
                <div className="flex flex-wrap items-center gap-4">
                  <ShareDialog title={report.title} surface="complete">
                    <Button type="button" variant="outline" className="h-10 px-4">
                      <Share2 aria-hidden="true" className="size-4" />
                      Share this report
                    </Button>
                  </ShareDialog>
                  <a
                    href={CREDIT.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                  >
                    Follow webDavao updates
                  </a>
                </div>
                <Link
                  to="/editions"
                  className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  Browse all editions
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
