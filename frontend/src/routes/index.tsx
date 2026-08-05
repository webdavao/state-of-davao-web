import type { ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Clock, Database, Lock, SkipForward } from 'lucide-react'

import { WebDavaoLogo, Wordmark } from '@/components/brand/wordmark'
import { ThemeToggle } from '@/components/theme-toggle'
import {
  SurveyLoadError,
  SurveyLoading,
  SurveyUnavailable,
} from '@/components/survey/survey-states'
import { Button } from '@/components/ui/button'
import { CREDIT, ESTIMATED_TIME, LANDING, TAGLINE } from '@/content/site'
import { useAnalytics, useTrackOnce } from '@/hooks/use-analytics'
import { useSurveySchema } from '@/hooks/use-survey'
import { allQuestions } from '@/lib/answers'
import { EDITION } from '@/lib/edition'
import type { EditionSchema } from '@/lib/survey-schema'

export const Route = createFileRoute('/')({
  component: LandingPage,
})

/**
 * The front door: an honest length, who runs it, and what happens to the
 * answers. See the layout rules in the project docs for why this is its own page.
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

function OpenEdition({ schema }: { schema: EditionSchema }) {
  const track = useAnalytics()
  const questions = allQuestions(schema)
  const required = questions.filter((question) => question.required).length

  const facts = [
    { icon: Clock, label: `About ${ESTIMATED_TIME}` },
    {
      icon: SkipForward,
      label:
        required === questions.length
          ? `${questions.length} questions`
          : `${questions.length} questions, ${required === 1 ? 'one is' : `${required} are`} required`,
    },
    { icon: Lock, label: 'Anonymous' },
    { icon: Database, label: 'Open data' },
  ]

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
      <section className="bg-hero text-hero-foreground">
        <div className="mx-auto grid w-full max-w-3xl gap-7 px-4 pt-5 pb-14 sm:pb-20">
          <div className="flex justify-end">
            <ThemeToggle onDark />
          </div>

          <div className="mt-6 grid gap-5 sm:mt-10">
            {/* The lockup is the title — it carries the name and the edition,
                so setting both as type as well would say it twice. The h1 is
                real: screen readers get the alt as its text. */}
            <h1>
              <Wordmark className="h-20 sm:h-28" tone="mid" alt={schema.title} />
            </h1>
            <p className="max-w-xl text-lg text-hero-foreground/90 text-pretty">{TAGLINE}</p>
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-hero-foreground/90">
            {facts.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-1.5">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
            {start}
            <p className="text-sm text-hero-foreground/90">No account needed.</p>
          </div>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-3xl gap-12 px-4 py-12 sm:py-16">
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

        {/* Total length made concrete: a better answer to "how long is this
            really" than a progress bar can give once you are already inside. */}
        <section aria-labelledby="whats-inside" className="grid gap-4">
          <h2 id="whats-inside" className="font-heading text-lg font-semibold">
            What it asks about
          </h2>
          <ol className="divide-y overflow-hidden rounded-xl border bg-card">
            {schema.sections.map((section, index) => (
              <li key={section.key} className="flex items-baseline gap-3 px-4 py-3 text-sm">
                <span className="w-4 shrink-0 font-heading font-bold tabular-nums text-primary">
                  {index + 1}
                </span>
                <span className="flex-1 font-medium">{section.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {section.questions.length === 1
                    ? '1 question'
                    : `${section.questions.length} questions`}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="the-promises" className="grid gap-4">
          <h2 id="the-promises" className="font-heading text-lg font-semibold">
            Before you start
          </h2>
          <dl className="grid gap-5 sm:grid-cols-2">
            {LANDING.promises.map((promise) => (
              <div key={promise.title} className="grid gap-1.5">
                <dt className="text-sm font-medium">{promise.title}</dt>
                <dd className="text-sm leading-relaxed text-muted-foreground">{promise.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Repeated, so acting on the promises above is not a scroll back up. */}
        <div className="flex flex-wrap items-center gap-4 border-t pt-8">{start}</div>
      </div>
    </>
  )
}
