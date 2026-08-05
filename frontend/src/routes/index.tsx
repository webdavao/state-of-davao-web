import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Clock, Database, Lock, SkipForward } from 'lucide-react'

import {
  SurveyLoadError,
  SurveyLoading,
  SurveyUnavailable,
} from '@/components/survey/survey-states'
import { Button } from '@/components/ui/button'
import { ESTIMATED_TIME, LANDING, TAGLINE } from '@/content/site'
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
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
        <SurveyLoading />
      </div>
    )
  }

  if (error || !schema) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
        <SurveyLoadError onRetry={() => void refetch()} isRetrying={isFetching} />
      </div>
    )
  }

  if (schema.status !== 'open') {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
        <SurveyUnavailable title={schema.title} status={schema.status} />
      </div>
    )
  }

  return <OpenEdition schema={schema} />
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

  const start = (
    <Button
      asChild
      className="h-11 px-6 text-base"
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
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-16">
      <div className="grid gap-12">
        <section className="grid gap-6">
          <div className="grid gap-3">
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {schema.title}
            </h1>
            <p className="text-lg text-muted-foreground text-pretty">{TAGLINE}</p>
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {facts.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-1.5">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
              </li>
            ))}
          </ul>

          <div className="grid gap-4 text-base leading-relaxed">
            <p>{LANDING.intro}</p>
            {LANDING.why.map((line) => (
              <p key={line} className="text-muted-foreground">
                {line}
              </p>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {start}
            <p className="text-sm text-muted-foreground">No account needed.</p>
          </div>
        </section>

        {/* Total length made concrete: a better answer to "how long is this
            really" than a progress bar can give once you are already inside. */}
        <section aria-labelledby="whats-inside" className="grid gap-4">
          <h2 id="whats-inside" className="font-heading text-lg font-semibold">
            What it asks about
          </h2>
          <ol className="grid gap-px overflow-hidden rounded-xl ring-1 ring-foreground/10">
            {schema.sections.map((section, index) => (
              <li
                key={section.key}
                className="flex items-baseline gap-3 bg-card px-4 py-3 text-sm outline outline-border/60"
              >
                <span className="w-4 shrink-0 tabular-nums text-muted-foreground">{index + 1}</span>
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
    </div>
  )
}
