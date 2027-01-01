import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { SurveyForm } from '@/components/survey/survey-form'
import { SurveyHeader } from '@/components/survey/survey-header'
import {
  SurveyLoadError,
  SurveyLoading,
  SurveyUnavailable,
} from '@/components/survey/survey-states'
import { useTrackOnce } from '@/hooks/use-analytics'
import { surveyKeys, surveySchemaQueryOptions, useSurveySchema } from '@/hooks/use-survey'
import { EDITION } from '@/lib/edition'
import { SurveyChromeProvider } from '@/lib/survey-chrome'
import type { EditionSchema } from '@/lib/survey-schema'

const SURVEY_CANONICAL = 'https://state.webdavao.org/survey'

interface SurveySearch {
  step?: number
}

export const Route = createFileRoute('/survey')({
  // Keeping the step in the URL makes browser back/forward walk the form.
  // Keep `step` optional so bare `/survey` returns HTTP 200 instead of a 307
  // redirect to `/survey?step=0` during SSR.
  validateSearch: (search: Record<string, unknown>): SurveySearch => {
    if (search.step === undefined || search.step === null || search.step === '') return {}
    return { step: Math.max(0, Number(search.step) || 0) }
  },
  loader: async ({ context }) => {
    await context.queryClient.prefetchQuery(surveySchemaQueryOptions(EDITION))
    return context.queryClient.getQueryData<EditionSchema>(surveyKeys.schema(EDITION)) ?? null
  },
  head: ({ loaderData }) => {
    const editionTitle = loaderData?.title ?? 'State of Davao Web 2026'
    const title = `Take the Survey — ${editionTitle}`
    return {
      meta: [
        { title },
        { property: 'og:title', content: title },
        { property: 'og:url', content: SURVEY_CANONICAL },
        { name: 'twitter:title', content: title },
      ],
      links: [{ rel: 'canonical', href: SURVEY_CANONICAL }],
    }
  },
  component: SurveyPage,
})

function SurveyPage() {
  const { step = 0 } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: schema, isPending, isFetching, error, refetch } = useSurveySchema(EDITION)

  // Keyed on the outcome, so a refetch does not re-report it.
  const outcome = isPending ? 'pending' : error || !schema ? 'failed' : schema.status
  useTrackOnce(
    `${EDITION}:${outcome}`,
    outcome === 'pending'
      ? null
      : outcome === 'failed'
        ? { name: 'survey_load_failed', edition: EDITION }
        : schema && schema.status === 'open'
          ? {
              name: 'survey_loaded',
              edition: schema.edition,
              version: schema.version,
              sections: schema.sections.length,
            }
          : { name: 'survey_unavailable', edition: EDITION, status: outcome },
  )

  // The form publishes its position and the header consumes it.
  return (
    <SurveyChromeProvider>
      <SurveyHeader />

      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
        {isPending ? (
          <SurveyLoading />
        ) : error || !schema ? (
          <SurveyLoadError onRetry={() => void refetch()} isRetrying={isFetching} />
        ) : schema.status !== 'open' ? (
          <SurveyUnavailable title={schema.title} status={schema.status} />
        ) : (
          <SurveyForm
            schema={schema}
            step={step}
            onStepChange={(next) => navigate({ search: { step: next }, replace: false })}
          />
        )}
      </div>
    </SurveyChromeProvider>
  )
}
