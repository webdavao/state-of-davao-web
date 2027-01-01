import { useState } from 'react'
import { BarChart3, Check, Link2, Lock, Quote, Table2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { REPORTS } from '@/content/site'
import type { ReportItem, ReportSection } from '@/lib/results-schema'
import {
  buildCitationText,
  formatCountOfAsked,
  formatSharePercent,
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

function itemShareLabel(item: ReportItem, asked: number): string {
  if (item.suppressed || item.count === null) return 'Withheld'
  if (typeof item.sharePct === 'number') {
    const rounded = Math.round(item.sharePct * 10) / 10
    return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`
  }
  return formatSharePercent(item.count, asked)
}

function itemBarWidth(item: ReportItem, maxCount: number): number {
  if (item.suppressed || item.count === null || maxCount <= 0) return 0
  return Math.max(2, Math.round((item.count / maxCount) * 1000) / 10)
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
  const maxCount = items.reduce(
    (max, item) => (item.suppressed || item.count === null ? max : Math.max(max, item.count)),
    0,
  )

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

  return (
    <article
      id={section.id}
      aria-labelledby={`${section.id}-heading`}
      className="group/section scroll-mt-20 border-t border-border pt-8 first:border-t-0 first:pt-0"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid max-w-prose gap-1.5">
          <div className="flex items-start gap-2">
            <h3
              id={`${section.id}-heading`}
              className="font-heading text-xl font-semibold tracking-[-0.015em] text-foreground"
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

          <p className="text-base leading-relaxed text-foreground/88">{section.summary}</p>
        </div>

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
      </div>

      <p className="sr-only" aria-live="polite">
        {liveMessage}
      </p>

      {/* Denominator and status line directly below the heading/summary */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <p className="tabular-nums">
          <span>{section.asked} respondents asked</span>
          {section.multipleChoice && <span> · Multiple selections allowed</span>}
          {typeof section.notAsked === 'number' && section.notAsked > 0 && (
            <span> · {section.notAsked} not asked (earlier revision)</span>
          )}
          {section.status === 'coarsened' && <span> · Coarsened bands</span>}
          {section.status === 'withheld' && <span> · Withheld (k = {kThreshold})</span>}
        </p>

        {!isWithheld && !isThemes && !isTableOnly && items.length > 0 && (
          <div
            role="group"
            aria-label={`View mode for ${section.title}`}
            className="inline-flex rounded-lg border border-border bg-card p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'visual'}
              onClick={() => setViewMode('visual')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                viewMode === 'visual'
                  ? 'bg-secondary text-secondary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <BarChart3 aria-hidden="true" className="size-3.5" />
              Chart
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                viewMode === 'table'
                  ? 'bg-secondary text-secondary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Table2 aria-hidden="true" className="size-3.5" />
              Table
            </button>
          </div>
        )}
      </div>

      {section.cohortNote && (
        <p className="mt-3 rounded-lg bg-muted/75 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <strong className="font-semibold text-foreground">Cohort note: </strong>
          {section.cohortNote}
        </p>
      )}

      {section.coarsenedNote && section.status === 'coarsened' && (
        <p className="mt-3 rounded-lg bg-muted/75 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <strong className="font-semibold text-foreground">Coarsened for privacy: </strong>
          {section.coarsenedNote}
        </p>
      )}

      {isWithheld ? (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-muted/45 p-5">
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
      ) : isThemes ? (
        <ul className="mt-5 grid divide-y divide-border border-y border-border">
          {themes.map((theme) => (
            <li key={theme.id} className="grid gap-1.5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h4 className="font-heading text-base font-semibold text-foreground">
                  {theme.title}
                </h4>
                {theme.signalLabel && (
                  <span className="text-xs text-muted-foreground">{theme.signalLabel}</span>
                )}
              </div>
              <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
                {theme.summary}
              </p>
              {theme.actionTakeaway && (
                <p className="pt-0.5 text-xs text-foreground/85">
                  <strong className="font-medium">Planned follow-up: </strong>
                  {theme.actionTakeaway}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : viewMode === 'visual' ? (
        <div className="mt-5">
          <ul className="grid gap-3.5" aria-hidden="true">
            {items.map((item) => {
              const suppressed = Boolean(item.suppressed || item.count === null)
              const width = itemBarWidth(item, maxCount)
              const share = itemShareLabel(item, section.asked)

              return (
                <li key={item.key} className="grid gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
                    <span className="font-medium text-foreground">{item.label}</span>
                    {suppressed ? (
                      <span className="text-xs text-muted-foreground">Withheld</span>
                    ) : (
                      <span className="text-sm text-foreground/88 tabular-nums">
                        <strong className="font-semibold text-foreground">{item.count}</strong>
                        <span className="text-muted-foreground"> of {section.asked}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{share}</span>
                      </span>
                    )}
                  </div>
                  <div
                    aria-hidden="true"
                    className={cn(
                      'h-2.5 w-full overflow-hidden rounded-full',
                      suppressed
                        ? 'border border-dashed border-border bg-transparent'
                        : 'bg-muted',
                    )}
                  >
                    {!suppressed && (
                      <div
                        className="h-full rounded-full bg-chart-1 transition-[width] duration-300 ease-out"
                        style={{ width: `${width}%` }}
                      />
                    )}
                  </div>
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
        <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-card">
          <DataTable section={section} items={items} />
        </div>
      )}

      {section.footnote && (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{section.footnote}</p>
      )}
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
    <table className="w-full min-w-[26rem] border-collapse text-left text-sm">
      <caption className="sr-only">
        {section.title} ({section.asked} respondents asked)
      </caption>
      <thead>
        <tr className="border-b border-border bg-muted/45 text-xs font-medium text-muted-foreground">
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
      <tbody className="divide-y divide-border/75">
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
                {suppressed ? 'Withheld' : itemShareLabel(item, section.asked)}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
