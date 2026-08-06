import type { ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Share2 } from 'lucide-react'

import { WebDavaoLogo, Wordmark } from '@/components/brand/wordmark'
import { ShareDialog } from '@/components/share/share-dialog'
import { ThemeToggle } from '@/components/theme-toggle'
import {
  SurveyLoadError,
  SurveyLoading,
  SurveyUnavailable,
} from '@/components/survey/survey-states'
import { Button } from '@/components/ui/button'
import { CREDIT, ESTIMATED_TIME, LANDING, SHARE, TAGLINE } from '@/content/site'
import { useAnalytics, useTrackOnce } from '@/hooks/use-analytics'
import { useSurveySchema } from '@/hooks/use-survey'
import { EDITION } from '@/lib/edition'
import { cn } from '@/lib/utils'
import type { EditionSchema, Section } from '@/lib/survey-schema'

export const Route = createFileRoute('/')({
  component: LandingPage,
})

/**
 * The front door: an honest length, who runs it, and what happens to the
 * answers. See the layout rules in CLAUDE.md for why this is its own page.
 */
function LandingPage() {
  const { data: schema, isPending, isFetching, error, refetch } = useSurveySchema(EDITION)

  const outcome = isPending ? 'pending' : error || !schema ? 'failed' : schema.status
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

  if (error || !schema) {
    return (
      <Bare>
        <SurveyLoadError onRetry={() => void refetch()} isRetrying={isFetching} />
      </Bare>
    )
  }

  if (schema.status !== 'open') {
    return (
      <Bare>
        <SurveyUnavailable title={schema.title} status={schema.status} />
      </Bare>
    )
  }

  return <OpenEdition schema={schema} />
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

/**
 * A range where a gate hides most of a section, so the AI step does not read as
 * six questions to somebody who will be asked one. Derived rather than written
 * down: this number sits next to the stated length, and it is the one figure on
 * the page that talks a respondent out of starting.
 */
function questionCount(section: Section): string {
  const total = section.questions.length
  const always = section.questions.filter((question) => !question.showWhen).length
  if (always < total) return `${always}–${total} questions`
  return total === 1 ? '1 question' : `${total} questions`
}

function OpenEdition({ schema }: { schema: EditionSchema }) {
  const track = useAnalytics()

  // Gold, not the deep green primary: the CTA has to carry against a hero in
  // that same green. It also separates "start" from the form's own Next.
  const start = (
    <Button
      asChild
      className="h-11 bg-brand px-6 text-base text-brand-foreground hover:bg-brand/85"
      onClick={() =>
        track({ name: 'survey_started', edition: schema.edition, sections: schema.sections.length })
      }
    >
      <Link to="/survey" search={{ step: 0 }}>
        Start the survey
        <ArrowRight aria-hidden="true" data-icon="inline-end" />
      </Link>
    </Button>
  )

  return (
    <>
      {/* The hero owns the top edge — no navbar above it. The wordmark sits
          inside it as brand rather than as chrome. */}
      <section className="relative overflow-hidden bg-hero text-hero-foreground">
        <div className="mx-auto grid w-full max-w-3xl gap-5 px-4 pt-4 pb-8 sm:pt-6 sm:pb-10">
          <div className="flex justify-end">
            <ThemeToggle onDark />
          </div>

          <div className="grid gap-6">
            {/* The lockup is the title — it carries the name and the edition,
                so setting both as type as well would say it twice. The h1 is
                real: screen readers get the alt as its text. */}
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
              <Wordmark className="block h-20 sm:h-28" tone="mid" alt={schema.title} />
            </h1>
            <p className="max-w-xl text-lg text-hero-foreground/90 text-pretty">{TAGLINE}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {start}
            <p className="text-sm text-hero-foreground/90">Takes {ESTIMATED_TIME}.</p>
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

          {/* Directly under "community-run", which is the sentence that raises
              "run by whom?". Who is asking measurably affects whether people
              answer, so the credit belongs where the question occurs rather
              than only in the footer. */}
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
            {schema.sections.map((section, index) => (
              <li
                key={section.key}
                className="grid grid-cols-[1.25rem_1fr] gap-x-3 pb-5 last:pb-0"
              >
                <div className="relative">
                  {index > 0 && <Rail className="top-0 h-[0.8125rem]" />}
                  {/* -bottom-5: this column is a grid item, so bottom-0 stops
                      above the li's pb-5 and breaks the rail between nodes. */}
                  {index < schema.sections.length - 1 && (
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
                      {questionCount(section)}
                    </span>
                  </div>
                  {LANDING.sectionBlurbs[section.key] && (
                    <p className="text-sm text-muted-foreground text-pretty">
                      {LANDING.sectionBlurbs[section.key]}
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
              one and its body floats away from its title. */}
          <dl className="grid gap-5 sm:grid-cols-2">
            {LANDING.promises.map((promise) => (
              <div key={promise.title} className="grid content-start gap-1.5">
                <dt className="text-sm font-medium">{promise.title}</dt>
                <dd className="text-sm leading-relaxed text-muted-foreground">{promise.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Repeated, so acting on the promises above is not a scroll back up.
            Share sits beside it for the reader who is not going to answer:
            passing it on is the other thing this page can be worth. */}
        <div className="flex flex-wrap items-center gap-4 border-t pt-8">
          {start}
          <ShareDialog title={schema.title} surface="landing">
            <Button type="button" variant="outline" className="h-11 px-5 text-base">
              <Share2 aria-hidden="true" data-icon="inline-start" />
              {SHARE.title}
            </Button>
          </ShareDialog>
        </div>
      </div>
    </>
  )
}
