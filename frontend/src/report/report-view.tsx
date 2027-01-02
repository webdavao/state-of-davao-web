import { Link } from '@tanstack/react-router'
import { Database, FileText, Share2 } from 'lucide-react'

import { ShareDialog } from '@/components/share/share-dialog'
import { Button } from '@/components/ui/button'
import { ACTIVE_EDITION } from '@/content/edition'
import { CREDIT } from '@/content/site'
import type { EditionReleasePayload, ReportChapter } from '@/lib/results-schema'
import { formatPublishedDate } from '@/lib/structured-data'
import { DataQuestion } from '@/report/data-question'
import { NotifyForm } from '@/report/notify-form'
import { ReportChapterBar } from '@/report/report-chapter-bar'
import { ReportContents, type ContentsItem } from '@/report/report-contents'
import { ReportHero } from '@/report/report-hero'
import { WithheldLedger, type WithheldLedgerEntry } from '@/report/withheld-ledger'
import './report.css'

interface ReportViewProps {
  payload: EditionReleasePayload
  isHome?: boolean
}

function ChapterOpener({
  id,
  title,
  lead,
}: {
  id: string
  title: string
  lead?: string
}) {
  return (
    <header className="grid gap-3 border-b border-border pb-6 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.15fr)] lg:items-end lg:gap-10">
      <h2
        id={`${id}-heading`}
        className="font-heading text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.02em] text-foreground sm:text-[2.25rem]"
      >
        {title}
      </h2>
      {lead && (
        <p className="max-w-[52ch] text-base leading-relaxed text-muted-foreground">{lead}</p>
      )}
    </header>
  )
}

function TakeawaysBlock({
  takeaways,
  commitments,
}: {
  takeaways: EditionReleasePayload['report']['takeaways']
  commitments: EditionReleasePayload['report']['commitments']
}) {
  return (
    <div className="grid gap-12">
      {takeaways.length > 0 && (
        <ul className="grid divide-y divide-border border-b border-border">
          {takeaways.map((takeaway) => (
            <li
              key={takeaway.id}
              className="grid gap-3 py-6 first:pt-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-10"
            >
              <div className="grid gap-1.5">
                <h3 className="font-heading text-xl leading-[1.28] font-semibold tracking-[-0.015em] text-foreground sm:text-[1.375rem]">
                  {takeaway.finding}
                </h3>
                {takeaway.basis && (
                  <p className="max-w-prose text-sm leading-relaxed text-muted-foreground tabular-nums">
                    {takeaway.basis}
                  </p>
                )}
              </div>

              {(takeaway.action || takeaway.sectionId) && (
                <div className="flex flex-col justify-between gap-2 text-sm lg:items-start">
                  {takeaway.action && (
                    <p className="max-w-prose leading-relaxed text-foreground/88">
                      <strong className="font-semibold text-foreground">Action: </strong>
                      {takeaway.action}
                    </p>
                  )}
                  {takeaway.sectionId && (
                    <a
                      href={`#${takeaway.sectionId}`}
                      className="w-fit text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80"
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
        <div className="grid gap-5">
          <h3 className="font-heading text-xl font-semibold tracking-[-0.015em] text-foreground sm:text-2xl">
            What webDavao is doing next
          </h3>
          <dl className="grid divide-y divide-border border-y border-border">
            {commitments.map((commitment) => (
              <div
                key={commitment.title}
                className="grid gap-1.5 py-4 sm:grid-cols-[14rem_1fr] sm:gap-6"
              >
                <dt className="font-medium text-foreground">
                  {commitment.title}
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground tabular-nums">
                    {commitment.timeline}
                  </span>
                </dt>
                <dd className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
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
    <div className="grid gap-10">
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
        <div className="grid content-start gap-8">
          {report.methodologySummary.length > 0 && (
            <div className="grid gap-3">
              <h3 className="font-heading text-xl font-semibold tracking-[-0.015em] text-foreground">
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
              <h3 className="font-heading text-xl font-semibold tracking-[-0.015em] text-foreground">
                Privacy and disclosure
              </h3>
              <ul className="grid list-disc gap-2.5 pl-5 text-sm leading-relaxed text-muted-foreground">
                {report.disclosureSummary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="grid content-start gap-8">
          {report.limitations.length > 0 && (
            <div className="grid gap-3">
              <h3 className="font-heading text-xl font-semibold tracking-[-0.015em] text-foreground">
                Limitations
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
              <h3 className="font-heading text-xl font-semibold tracking-[-0.015em] text-foreground">
                Release log
              </h3>
              <ul className="grid divide-y divide-border rounded-md border border-border bg-card">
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
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button asChild className="h-10 rounded-md px-4">
          {edition === ACTIVE_EDITION ? (
            <Link to="/2026/data">
              <Database aria-hidden="true" className="size-4" />
              Browse files &amp; SHA-256 checksums
            </Link>
          ) : (
            <a href={`/${encodeURIComponent(edition)}/data`}>
              <Database aria-hidden="true" className="size-4" />
              Browse files &amp; SHA-256 checksums
            </a>
          )}
        </Button>
        <Button asChild variant="outline" className="h-10 rounded-md px-4">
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

  const withheldEntries: WithheldLedgerEntry[] = []
  const bodyChapters: Array<ReportChapter & { visibleSections: ReportChapter['sections'] }> = []
  let methodologyChapter: (ReportChapter & { visibleSections: ReportChapter['sections'] }) | null =
    null
  let takeawaysChapter: ReportChapter | null = null

  for (const chapter of report.chapters) {
    const visibleSections = []
    for (const section of chapter.sections) {
      if (section.status === 'withheld') {
        withheldEntries.push({ chapterTitle: chapter.title, section })
      } else {
        visibleSections.push(section)
      }
    }

    if (chapter.id === 'key-takeaways') {
      takeawaysChapter = { ...chapter, sections: visibleSections }
      continue
    }

    if (chapter.id === 'methodology-and-disclosure') {
      methodologyChapter = { ...chapter, visibleSections }
      continue
    }

    if (visibleSections.length > 0) {
      bodyChapters.push({ ...chapter, visibleSections })
    }
  }

  const showTakeaways =
    Boolean(takeawaysChapter) || report.takeaways.length > 0 || report.commitments.length > 0

  const contentsItems: ContentsItem[] = [
    ...(showTakeaways
      ? [
          {
            id: 'key-takeaways',
            title: takeawaysChapter?.title ?? 'Key takeaways',
            lead: takeawaysChapter?.lead,
          },
        ]
      : []),
    ...bodyChapters.map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      lead: chapter.lead,
    })),
    ...(withheldEntries.length > 0
      ? [
          {
            id: 'what-we-held-back',
            title: 'What we held back',
            lead: `${withheldEntries.length} ${withheldEntries.length === 1 ? 'question' : 'questions'} listed under k = ${report.kThreshold} small-cell protection.`,
          },
        ]
      : []),
    {
      id: 'methodology-and-disclosure',
      title: methodologyChapter?.title ?? 'Methodology & disclosure',
      lead: methodologyChapter?.lead,
    },
    {
      id: 'next-edition',
      title: `${nextEdition} edition updates`,
      lead: `Leave an email for one reminder when the ${nextEdition} survey opens.`,
    },
  ]

  return (
    <div data-report-edition="2026" className="min-h-screen bg-background text-foreground">
      <ReportHero
        report={report}
        manifest={manifest}
        edition={edition}
        version={version}
        isHome={isHome}
      />

      <ReportContents items={contentsItems} report={report} />

      <ReportChapterBar items={contentsItems} edition={edition} />

      <main className="mx-auto grid w-full max-w-6xl gap-16 px-4 py-12 sm:gap-20 sm:px-6 sm:py-16">
        {showTakeaways && (
          <section
            id="key-takeaways"
            aria-labelledby="key-takeaways-heading"
            className="scroll-mt-20 grid gap-8"
          >
            <ChapterOpener
              id="key-takeaways"
              title={takeawaysChapter?.title ?? 'Key takeaways'}
              lead={takeawaysChapter?.lead}
            />
            <TakeawaysBlock takeaways={report.takeaways} commitments={report.commitments} />
            {takeawaysChapter && takeawaysChapter.sections.length > 0 && (
              <div className="grid gap-10">
                {takeawaysChapter.sections.map((section) => (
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
          </section>
        )}

        {bodyChapters.map((chapter) => (
          <section
            key={chapter.id}
            id={chapter.id}
            aria-labelledby={`${chapter.id}-heading`}
            className="scroll-mt-20 grid gap-8 border-t border-border pt-12 first:border-t-0 first:pt-0"
          >
            <ChapterOpener id={chapter.id} title={chapter.title} lead={chapter.lead} />
            <div className="grid gap-12">
              {chapter.visibleSections.map((section) => (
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
          </section>
        ))}

        <WithheldLedger entries={withheldEntries} kThreshold={report.kThreshold} />

        <section
          id="methodology-and-disclosure"
          aria-labelledby="methodology-and-disclosure-heading"
          className="scroll-mt-20 grid gap-8 border-t border-border pt-12"
        >
          <ChapterOpener
            id="methodology-and-disclosure"
            title={methodologyChapter?.title ?? 'Methodology & disclosure'}
            lead={methodologyChapter?.lead}
          />
          {methodologyChapter && methodologyChapter.visibleSections.length > 0 && (
            <div className="grid gap-10">
              {methodologyChapter.visibleSections.map((section) => (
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
          <MethodologyBlock report={report} manifest={manifest} edition={edition} />
        </section>

        <section
          id="next-edition"
          aria-label={`${nextEdition} edition updates`}
          className="scroll-mt-20 grid gap-6 border-t border-border pt-12"
        >
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-end">
            <NotifyForm edition={nextEdition} className="rounded-md" />

            <div className="flex flex-wrap items-center gap-4 pb-1 text-sm lg:flex-col lg:items-start lg:gap-3">
              <ShareDialog title={report.title} surface="complete">
                <Button type="button" variant="outline" className="h-10 rounded-md px-4">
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
              <Link
                to="/editions"
                className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Browse all editions
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
