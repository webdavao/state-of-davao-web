import type { ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Share2 } from 'lucide-react'

import { WebDavaoLogo, Wordmark } from '@/components/brand/wordmark'
import { ShareDialog } from '@/components/share/share-dialog'
import {
  SurveyLoadError,
  SurveyLoading,
  SurveyUnavailable,
} from '@/components/survey/survey-states'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import {
  ACTIVE_EDITION,
  EDITION,
  ESTIMATED_TIME,
  SURVEY_SECTIONS_OVERVIEW,
  SURVEY_TITLE,
} from '@/content/edition'
import { CREDIT, LANDING, REPORTS, SHARE, TAGLINE } from '@/content/site'
import { useAnalytics, useTrackOnce } from '@/hooks/use-analytics'
import {
  editionReleaseQueryOptions,
  resultsEditionsQueryOptions,
  resultsKeys,
  useEditionRelease,
  useResultsEditions,
} from '@/hooks/use-results'
import { editionsQueryOptions, surveyKeys, useEditions } from '@/hooks/use-survey'
import type { EditionReleasePayload, EditionReleaseSummary } from '@/lib/results-schema'
import { buildReportJsonLd, SITE_ORIGIN } from '@/lib/structured-data'
import type { EditionSummary } from '@/lib/survey-schema'
import { cn } from '@/lib/utils'
import { NotifyForm } from '@/report/notify-form'
import { ReportView } from '@/report/report-view'

const LANDING_CANONICAL = `${SITE_ORIGIN}/`

export const Route = createFileRoute('/')({
  loader: async ({ context }) => {
    await Promise.allSettled([
      context.queryClient.prefetchQuery(editionsQueryOptions()),
      context.queryClient.prefetchQuery(resultsEditionsQueryOptions()),
    ])

    const surveyEditions =
      context.queryClient.getQueryData<EditionSummary[]>(surveyKeys.editions()) ?? []
    const currentEdition = surveyEditions.find((item) => item.edition === EDITION) ?? null
    const editions =
      context.queryClient.getQueryData<EditionReleaseSummary[]>(resultsKeys.editions()) ?? []

    let release: EditionReleasePayload | null = null
    const hasCurrentRelease = editions.some((item) => item.edition === EDITION)
    if (currentEdition?.status === 'closed' && hasCurrentRelease) {
      await context.queryClient
        .prefetchQuery(editionReleaseQueryOptions(EDITION))
        .catch(() => undefined)
      release =
        context.queryClient.getQueryData<EditionReleasePayload>(resultsKeys.release(EDITION)) ??
        null
    }

    return { currentEdition, editions, release }
  },
  head: ({ loaderData }) => {
    const release = loaderData?.release
    if (release) {
      const title = release.report.title
      const description = release.report.subtitle
      return {
        meta: [
          { title },
          { name: 'description', content: description },
          { property: 'og:title', content: title },
          { property: 'og:description', content: description },
          { property: 'og:url', content: LANDING_CANONICAL },
          { name: 'twitter:title', content: title },
          { name: 'twitter:description', content: description },
        ],
        links: [{ rel: 'canonical', href: LANDING_CANONICAL }],
        scripts: [
          {
            type: 'application/ld+json',
            children: JSON.stringify(buildReportJsonLd(release, LANDING_CANONICAL)),
          },
        ],
      }
    }

    const title = loaderData?.currentEdition?.title ?? SURVEY_TITLE
    return {
      meta: [
        { title },
        { property: 'og:title', content: title },
        { property: 'og:url', content: LANDING_CANONICAL },
        { name: 'twitter:title', content: title },
      ],
      links: [{ rel: 'canonical', href: LANDING_CANONICAL }],
    }
  },
  component: LandingPage,
})

function EditionReportLink({
  edition,
  className,
  children,
}: {
  edition: string
  className?: string
  children: ReactNode
}) {
  if (edition === ACTIVE_EDITION) {
    return (
      <Link to="/2026" className={className}>
        {children}
      </Link>
    )
  }
  return (
    <a href={`/${encodeURIComponent(edition)}`} className={className}>
      {children}
    </a>
  )
}

function LandingPage() {
  const {
    data: surveyEditions,
    isPending,
    isFetching,
    error,
    refetch,
  } = useEditions()
  const { data: editions = [] } = useResultsEditions()

  const currentEdition = surveyEditions?.find((item) => item.edition === EDITION) ?? null
  const hasCurrentRelease = editions.some((item) => item.edition === EDITION)
  const shouldLoadRelease = currentEdition?.status === 'closed' && hasCurrentRelease
  const releaseQuery = useEditionRelease(shouldLoadRelease ? EDITION : '')

  const latestPublished = editions[0] ?? null
  const nextEdition = String(Number(EDITION) + 1 || 2027)

  const outcome = isPending ? 'pending' : error || !currentEdition ? 'failed' : currentEdition.status
  useTrackOnce(
    `${EDITION}:landing:${outcome}`,
    outcome === 'pending'
      ? null
      : outcome === 'failed'
        ? { name: 'survey_load_failed', edition: EDITION }
        : { name: 'landing_viewed', edition: EDITION, status: outcome },
  )

  if (isPending) {
    return (
      <Bare>
        <SurveyLoading />
      </Bare>
    )
  }

  if (error || !currentEdition) {
    return (
      <Bare>
        <SurveyLoadError onRetry={() => void refetch()} isRetrying={isFetching} />
      </Bare>
    )
  }

  if (currentEdition.status !== 'open') {
    if (shouldLoadRelease && releaseQuery.data) {
      return <ReportView payload={releaseQuery.data} isHome />
    }
    return (
      <Bare>
        <div className="grid gap-10">
          <SurveyUnavailable title={currentEdition.title} status={currentEdition.status} />
          <div className="mx-auto grid w-full max-w-xl gap-6">
            <NotifyForm edition={nextEdition} />
            <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
              <Link
                to="/editions"
                className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
              >
                Browse all editions
              </Link>
              {latestPublished && latestPublished.edition !== EDITION && (
                <EditionReportLink
                  edition={latestPublished.edition}
                  className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  Read the {latestPublished.edition} report
                </EditionReportLink>
              )}
            </div>
          </div>
        </div>
      </Bare>
    )
  }

  return (
    <OpenEdition
      edition={currentEdition.edition}
      title={currentEdition.title}
      latestPublished={latestPublished}
    />
  )
}

const RAYS = { width: '165%', x: 35.41, y: 49.84 }

const RAYS_BAND = 'linear-gradient(to bottom, #000 0%, #000 62%, transparent 76%)'

function Rail({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('absolute left-1/2 w-px -translate-x-1/2 bg-primary/25', className)}
    />
  )
}

/** A closed or unreachable edition still gets the brand, just no hero. */
function Bare({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="bg-banner text-banner-foreground">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4">
          <Wordmark className="h-8" tone="deep" />
          <ThemeToggle onDark />
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">{children}</div>
    </>
  )
}

function OpenEdition({
  edition,
  title,
  latestPublished,
}: {
  edition: string
  title: string
  latestPublished: EditionReleaseSummary | null
}) {
  const track = useAnalytics()

  // Gold, not the deep green primary: the hero is that same green.
  const start = (
    <Button
      asChild
      className="h-11 bg-brand px-6 text-base text-brand-foreground hover:bg-brand/85"
      onClick={() =>
        track({
          name: 'survey_started',
          edition,
          sections: SURVEY_SECTIONS_OVERVIEW.length,
        })
      }
    >
      <Link to="/survey" search={{ step: 0 }}>
        Start the survey
        <ArrowRight aria-hidden="true" />
      </Link>
    </Button>
  )

  return (
    <>
      {/* The hero owns the top edge; there is no navbar above it. */}
      <section className="relative overflow-hidden bg-hero text-hero-foreground">
        <div className="mx-auto grid w-full max-w-3xl gap-5 px-4 pt-4 pb-8 sm:pt-6 sm:pb-10">
          <div className="flex justify-end">
            <ThemeToggle onDark />
          </div>

          <div className="grid gap-6">
            {/* The lockup is the title; the h1 is real, and screen readers get
                the alt as its text. */}
            <h1 className="relative isolate w-fit">
              <img
                src="/brand/rays.png"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute -z-10 max-w-none opacity-60"
                style={{
                  width: RAYS.width,
                  left: '16.14%',
                  top: '50%',
                  translate: `${-RAYS.x}% ${-RAYS.y}%`,
                  maskImage: RAYS_BAND,
                  WebkitMaskImage: RAYS_BAND,
                }}
              />
              <Wordmark className="block h-20 sm:h-28" tone="mid" alt={title} />
            </h1>
            <p className="max-w-xl text-lg text-hero-foreground/90 text-pretty">{TAGLINE}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {start}
            <p className="text-sm text-hero-foreground/90">Takes {ESTIMATED_TIME}.</p>
            {latestPublished && (
              <EditionReportLink
                edition={latestPublished.edition}
                className="text-sm font-medium text-hero-foreground underline decoration-hero-foreground/45 underline-offset-4 hover:decoration-hero-foreground"
              >
                {REPORTS.readLatest} ({latestPublished.edition})
              </EditionReportLink>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-3xl gap-10 px-4 pt-8 pb-8 sm:pb-10">
        <section className="grid gap-4 text-base leading-relaxed">
          <p>{LANDING.intro}</p>
          {LANDING.why.map((line) => (
            <p key={line} className="text-muted-foreground">
              {line}
            </p>
          ))}

          {/* Directly under "community-run", the sentence that raises "run by
              whom?". */}
          <div className="mt-2 flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{CREDIT.lead}</span>
            <a
              href={CREDIT.url}
              target="_blank"
              rel="noreferrer noopener"
              className="rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <WebDavaoLogo className="h-8" />
            </a>
          </div>
        </section>

        <section aria-labelledby="whats-inside" className="grid gap-4">
          <h2 id="whats-inside" className="font-heading text-lg font-semibold">
            What it asks about
          </h2>
          <ol className="grid">
            {SURVEY_SECTIONS_OVERVIEW.map((section, index) => (
              <li
                key={section.key}
                className="grid grid-cols-[1.25rem_1fr] gap-x-3 pb-5 last:pb-0"
              >
                <div className="relative">
                  {index > 0 && <Rail className="top-0 h-[0.8125rem]" />}
                  {/* -bottom-5: this column is a grid item, so bottom-0 stops
                      above the li's pb-5 and breaks the rail. */}
                  {index < SURVEY_SECTIONS_OVERVIEW.length - 1 && (
                    <Rail className="top-[0.8125rem] -bottom-5" />
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute top-[0.5rem] left-1/2 size-2.5 -translate-x-1/2 rounded-full border-2 border-primary bg-background"
                  />
                </div>

                <div className="grid gap-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h3 className="font-heading font-semibold">{section.title}</h3>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {section.questionCountLabel}
                    </span>
                  </div>
                  {section.blurb && (
                    <p className="text-sm text-muted-foreground text-pretty">
                      {section.blurb}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="the-promises" className="grid gap-4">
          <h2 id="the-promises" className="font-heading text-lg font-semibold">
            Before you start
          </h2>
          {/* content-start, or the shorter card's rows stretch to the taller
              one. */}
          <dl className="grid gap-5 sm:grid-cols-2">
            {LANDING.promises.map((promise) => (
              <div key={promise.title} className="grid content-start gap-1.5">
                <dt className="text-sm font-medium">{promise.title}</dt>
                <dd className="text-sm leading-relaxed text-muted-foreground">{promise.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Repeated, so acting on the promises above is not a scroll back up. */}
        <div className="flex flex-wrap items-center gap-4 border-t pt-8">
          {start}
          <ShareDialog title={title} surface="landing">
            <Button type="button" variant="outline" className="h-11 px-5 text-base">
              <Share2 aria-hidden="true" />
              {SHARE.title}
            </Button>
          </ShareDialog>
        </div>
      </div>
    </>
  )
}
