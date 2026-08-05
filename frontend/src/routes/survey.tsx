import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { SurveyForm } from '@/components/survey/survey-form'
import { SurveyHeader } from '@/components/survey/survey-header'
import {
  SurveyLoadError,
  SurveyLoading,
  SurveyUnavailable,
} from '@/components/survey/survey-states'
import { useTrackOnce } from '@/hooks/use-analytics'
import { useSurveySchema } from '@/hooks/use-survey'
import { EDITION } from '@/lib/edition'
import { SurveyChromeProvider } from '@/lib/survey-chrome'

interface SurveySearch {
  step: number
}

export const Route = createFileRoute('/survey')({
  // Keeping the step in the URL makes browser back/forward walk the form.
  validateSearch: (search: Record<string, unknown>): SurveySearch => ({
    step: Math.max(0, Number(search.step ?? 0) || 0),
  }),
  component: SurveyPage,
})

function SurveyPage() {
  const { step } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: schema, isPending, isFetching, error, refetch } = useSurveySchema(EDITION)

  // One event describing how the page resolved: loaded, failed, or not open.
  // Keyed on the outcome so a refetch does not re-report it.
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

  // The form publishes its position and the header consumes it, so the two
  // share a provider scoped to this route rather than to the whole app.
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
