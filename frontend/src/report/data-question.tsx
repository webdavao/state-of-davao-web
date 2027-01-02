import { useState } from 'react'
import { BarChart3, Check, Grid2x2, Link2, Lock, Quote, Table2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { REPORTS } from '@/content/site'
import type { ReportItem, ReportSection } from '@/lib/results-schema'
import {
  buildCitationText,
  formatCountOfAsked,
  SITE_ORIGIN,
} from '@/lib/structured-data'
import { cn } from '@/lib/utils'

interface DataQuestionProps {
  section: ReportSection
  edition: string
  reportTitle: string
  fieldworkLabel: string
  kThreshold: number
}

const PIP_MODE_MAX_ASKED = 30

function formatPrecomputedShare(item: ReportItem): string {
  if (item.suppressed || item.count == null || item.sharePct == null) return 'Withheld'
  if (item.sharePct > 0 && item.sharePct < 1) return '<1%'
  if (Number.isInteger(item.sharePct)) return `${item.sharePct}%`
  return `${item.sharePct.toFixed(1)}%`
}

export function DataQuestion({
  section,
  edition,
  reportTitle,
  fieldworkLabel,
  kThreshold,
}: DataQuestionProps) {
  const [viewMode, setViewMode] = useState<'visual' | 'table'>(
    section.presentation === 'table_only' ? 'table' : 'visual',
  )
  const [liveMessage, setLiveMessage] = useState('')
  const [copiedAnchor, setCopiedAnchor] = useState(false)
  const [copiedCitation, setCopiedCitation] = useState(false)

  const items = section.items ?? []
  const themes = section.themes ?? []
  const isWithheld = section.status === 'withheld'
  const isThemes = section.presentation === 'themes'
  const isTableOnly = section.presentation === 'table_only'
  const usePipStrip =
    section.asked > 0 && section.asked <= PIP_MODE_MAX_ASKED && !isTableOnly && !isThemes

  const writeClipboard = async (text: string, kind: 'anchor' | 'citation') => {
    try {
      await navigator.clipboard.writeText(text)
      if (kind === 'anchor') {
        setCopiedAnchor(true)
        setLiveMessage(`Copied link to ${section.title}.`)
        window.setTimeout(() => setCopiedAnchor(false), 2000)
      } else {
        setCopiedCitation(true)
        setLiveMessage(`Copied citation for ${section.title}.`)
        window.setTimeout(() => setCopiedCitation(false), 2200)
      }
    } catch {
      setLiveMessage('Clipboard access was unavailable. Copy the address from your browser bar.')
    }
  }

  const handleCopyAnchor = () => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : SITE_ORIGIN
    void writeClipboard(`${origin}/${edition}#${section.id}`, 'anchor')
  }

  const handleCopyCitation = () => {
    const text = buildCitationText({
      edition,
      reportTitle,
      fieldworkLabel,
      section,
    })
    void writeClipboard(text, 'citation')
  }

  const metadataLine = (
    <p className="text-xs text-muted-foreground tabular-nums">
      <span>{section.asked} respondents asked</span>
      {section.multipleChoice && <span> · Multiple selections allowed</span>}
      {typeof section.notAsked === 'number' && section.notAsked > 0 && (
        <span> · {section.notAsked} not asked (earlier revision)</span>
      )}
      {section.status === 'coarsened' && <span> · Coarsened bands</span>}
      {section.status === 'withheld' && <span> · Withheld (k = {kThreshold})</span>}
    </p>
  )

  const notesBlock = (
    <>
      {section.cohortNote && (
        <p className="rounded-md bg-secondary px-3.5 py-2.5 text-xs leading-relaxed text-secondary-foreground">
          <strong className="font-semibold text-foreground">Cohort note: </strong>
          {section.cohortNote}
        </p>
      )}
      {section.coarsenedNote && section.status === 'coarsened' && (
        <p className="rounded-md bg-secondary px-3.5 py-2.5 text-xs leading-relaxed text-secondary-foreground">
          <strong className="font-semibold text-foreground">Coarsened for privacy: </strong>
          {section.coarsenedNote}
        </p>
      )}
      {section.footnote && (
        <p className="text-xs leading-relaxed text-muted-foreground">{section.footnote}</p>
      )}
    </>
  )

  const headingAndAnchor = (
    <div className="flex items-start gap-2">
      <h3
        id={`${section.id}-heading`}
        className="font-heading text-xl leading-[1.25] font-semibold tracking-[-0.015em] text-foreground sm:text-[1.375rem]"
      >
        {section.title}
      </h3>
      <button
        type="button"
        onClick={handleCopyAnchor}
        aria-label={`Copy link to ${section.title}`}
        className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-70 transition-opacity hover:bg-muted hover:text-foreground hover:opacity-100 focus-visible:opacity-100 sm:opacity-0 sm:group-hover/section:opacity-100"
      >
        {copiedAnchor ? (
          <Check aria-hidden="true" className="size-3.5 text-primary" />
        ) : (
          <Link2 aria-hidden="true" className="size-3.5" />
        )}
      </button>
    </div>
  )

  const citationButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleCopyCitation}
      className="h-8 w-fit shrink-0 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
    >
      {copiedCitation ? (
        <>
          <Check aria-hidden="true" className="size-3.5 text-primary" />
          Citation copied
        </>
      ) : (
        <>
          <Quote aria-hidden="true" className="size-3.5" />
          Copy citation
        </>
      )}
    </Button>
  )

  if (isThemes) {
    return (
      <article
        id={section.id}
        aria-labelledby={`${section.id}-heading`}
        className="group/section scroll-mt-24 border-t border-border pt-9 first:border-t-0 first:pt-0"
      >
        <div className="grid max-w-3xl gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="grid max-w-prose gap-2">
              {headingAndAnchor}
              <p className="text-base leading-relaxed text-foreground/88">{section.summary}</p>
              {metadataLine}
            </div>
            {citationButton}
          </div>

          <p className="sr-only" aria-live="polite">
            {liveMessage}
          </p>

          <ul className="grid max-w-prose divide-y divide-border border-y border-border">
            {themes.map((theme) => (
              <li key={theme.id} className="grid gap-1.5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h4 className="font-editorial text-base font-semibold text-foreground">
                    {theme.title}
                  </h4>
                  {theme.signalLabel && (
                    <span className="text-xs text-muted-foreground">{theme.signalLabel}</span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{theme.summary}</p>
                {theme.actionTakeaway && (
                  <p className="pt-0.5 text-xs text-foreground/85">
                    <strong className="font-medium">Planned follow-up: </strong>
                    {theme.actionTakeaway}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <div className="grid max-w-prose gap-2.5">{notesBlock}</div>
        </div>
      </article>
    )
  }

  return (
    <article
      id={section.id}
      aria-labelledby={`${section.id}-heading`}
      className="group/section scroll-mt-24 border-t border-border pt-9 first:border-t-0 first:pt-0"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.15fr)] lg:items-start lg:gap-10">
        {/* Left column: editorial context, denominator, notes */}
        <div className="grid max-w-prose gap-3">
          {headingAndAnchor}
          <p className="text-base leading-relaxed text-foreground/88">{section.summary}</p>
          {metadataLine}
          <div className="grid gap-2.5 pt-1">{notesBlock}</div>
          <p className="sr-only" aria-live="polite">
            {liveMessage}
          </p>
        </div>

        {/* Right column: controls + pip waffle / hairline bar / semantic table */}
        <div className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {!isWithheld && !isTableOnly && items.length > 0 ? (
              <div
                role="group"
                aria-label={`View mode for ${section.title}`}
                className="inline-flex rounded-md border border-border bg-card p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'visual'}
                  onClick={() => setViewMode('visual')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors',
                    viewMode === 'visual'
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {usePipStrip ? (
                    <Grid2x2 aria-hidden="true" className="size-3.5" />
                  ) : (
                    <BarChart3 aria-hidden="true" className="size-3.5" />
                  )}
                  {usePipStrip ? 'Pips' : 'Bars'}
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'table'}
                  onClick={() => setViewMode('table')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors',
                    viewMode === 'table'
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Table2 aria-hidden="true" className="size-3.5" />
                  Table
                </button>
              </div>
            ) : (
              <span />
            )}

            {citationButton}
          </div>

          {isWithheld ? (
            <div className="flex items-start gap-3 rounded-md border border-border bg-secondary/70 p-5">
              <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="grid gap-1 text-sm">
                <p className="font-medium text-foreground">
                  Distribution withheld to protect small groups
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  {section.withheldReason || REPORTS.smallCellExplanation}
                </p>
              </div>
            </div>
          ) : viewMode === 'visual' ? (
            <div>
              <ul className="grid gap-4" aria-hidden="true">
                {items.map((item) => {
                  const suppressed = Boolean(item.suppressed || item.count === null)
                  const share = formatPrecomputedShare(item)
                  const filledCount =
                    !suppressed && typeof item.count === 'number'
                      ? Math.max(0, Math.min(item.count, section.asked))
                      : 0

                  return (
                    <li key={item.key} className="grid gap-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
                        <span className="font-medium text-foreground">{item.label}</span>
                        {suppressed ? (
                          <span className="text-xs font-medium text-muted-foreground">
                            Withheld
                          </span>
                        ) : (
                          <span className="text-sm text-foreground tabular-nums">
                            <strong className="font-semibold">{item.count}</strong>
                            <span className="text-muted-foreground"> of {section.asked}</span>
                            <span className="ml-2 text-xs text-muted-foreground">{share}</span>
                          </span>
                        )}
                      </div>

                      {usePipStrip ? (
                        suppressed ? (
                          <div className="h-3.5 w-full rounded-[2px] border border-dashed border-[var(--withheld-slot-border)] bg-[var(--withheld-slot-bg)]" />
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {Array.from({ length: Math.max(0, section.asked) }, (_, index) => (
                              <span
                                key={index}
                                className={cn(
                                  'size-3 rounded-[2px] border sm:size-3.5',
                                  index < filledCount
                                    ? 'border-chart-1 bg-chart-1'
                                    : 'border-[var(--pip-empty)] bg-[var(--pip-empty-bg)]',
                                )}
                              />
                            ))}
                          </div>
                        )
                      ) : (
                        <div
                          className={cn(
                            'h-2 w-full overflow-hidden rounded-[2px]',
                            suppressed
                              ? 'border border-dashed border-[var(--withheld-slot-border)] bg-[var(--withheld-slot-bg)]'
                              : 'bg-muted',
                          )}
                        >
                          {!suppressed && (
                            <div
                              className="h-full rounded-[2px] bg-chart-1 transition-[width] duration-300 ease-out"
                              style={{ width: `${item.barWidthPct}%` }}
                            />
                          )}
                        </div>
                      )}

                      {item.note && (
                        <p className="text-xs text-muted-foreground">{item.note}</p>
                      )}
                    </li>
                  )
                })}
              </ul>

              {/* Screen readers always have direct access to the exact structured table */}
              <div className="sr-only">
                <DataTable section={section} items={items} />
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border bg-card">
              <DataTable section={section} items={items} />
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

function DataTable({
  section,
  items,
}: {
  section: ReportSection
  items: ReportItem[]
}) {
  return (
    <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
      <caption className="sr-only">
        {section.title} ({section.asked} respondents asked)
      </caption>
      <thead>
        <tr className="border-b border-border bg-muted text-xs font-medium text-muted-foreground">
          <th scope="col" className="px-4 py-2.5">
            Response
          </th>
          <th scope="col" className="px-4 py-2.5 text-right">
            Count
          </th>
          <th scope="col" className="px-4 py-2.5 text-right">
            Share of asked
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/80">
        {items.map((item) => {
          const suppressed = Boolean(item.suppressed || item.count === null)
          return (
            <tr key={item.key}>
              <th scope="row" className="px-4 py-2.5 font-normal text-foreground">
                <div>{item.label}</div>
                {item.note && (
                  <div className="mt-0.5 text-xs text-muted-foreground">{item.note}</div>
                )}
              </th>
              <td className="px-4 py-2.5 text-right whitespace-nowrap text-foreground tabular-nums">
                {suppressed ? 'Withheld' : formatCountOfAsked(item.count, section.asked)}
              </td>
              <td className="px-4 py-2.5 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                {suppressed ? 'Withheld' : formatPrecomputedShare(item)}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
