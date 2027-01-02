import { Link } from '@tanstack/react-router'
import { CalendarClock } from 'lucide-react'

import { Wordmark } from '@/components/brand/wordmark'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import type { EditionStatus } from '@/lib/survey-schema'
import { NotifyForm } from '@/report/notify-form'
import './report.css'

interface ReportPendingProps {
  edition: string
  title?: string
  surveyStatus?: EditionStatus
}

export function ReportPending({ edition, title, surveyStatus }: ReportPendingProps) {
  const isOpen = surveyStatus === 'open'
  const nextEdition = String(Number(edition) + 1 || 2027)
  const displayTitle = title ?? `State of Davao Web ${edition}`

  return (
    <div data-report-edition="2026" className="min-h-screen bg-background text-foreground">
      <header className="bg-banner text-banner-foreground">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between border-b border-banner-foreground/14 px-4 sm:px-6">
          <Link
            to="/"
            aria-label="State of Davao Web home"
            className="shrink-0 rounded-sm focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
          >
            <Wordmark className="h-7 sm:h-8" tone="deep" />
          </Link>
          <div className="flex items-center gap-4">
            <Link
              to="/editions"
              className="rounded-sm text-sm text-banner-foreground/84 hover:text-banner-foreground focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
            >
              All editions
            </Link>
            <ThemeToggle onDark />
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-2xl gap-8 px-4 py-14 sm:px-6 sm:py-20">
        <div className="grid gap-4 border-b border-border pb-8">
          <CalendarClock aria-hidden="true" className="size-7 text-muted-foreground" />
          <h1 className="font-heading text-3xl leading-[1.12] font-medium tracking-[-0.025em] text-balance text-foreground sm:text-4xl">
            The {edition} report is not published yet
          </h1>
          <p className="max-w-[56ch] text-base leading-relaxed text-muted-foreground">
            {isOpen
              ? `${displayTitle} is still collecting anonymous responses. Once fieldwork closes, we verify the responses, apply k = 5 small-cell protection, and publish the aggregate report and CC BY 4.0 data here.`
              : `Thank you to everyone who took part in ${displayTitle}. We are verifying responses, applying k = 5 small-cell disclosure checks, and preparing the anonymised aggregate report and open data bundle.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isOpen && (
            <Button asChild className="h-10 rounded-md px-5">
              <Link to="/survey" search={{ step: 0 }}>
                Take the survey
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" className="h-10 rounded-md px-5">
            <Link to="/editions">Browse all editions</Link>
          </Button>
        </div>

        <NotifyForm edition={nextEdition} className="rounded-md" />
      </main>
    </div>
  )
}
