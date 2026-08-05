import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { SurveyForm } from '@/components/survey/survey-form'
import { useTrackOnce } from '@/hooks/use-analytics'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useSurveySchema } from '@/hooks/use-survey'

/** Which edition this build collects for. */
const EDITION = import.meta.env.VITE_SURVEY_EDITION || '2025'

interface SurveySearch {
  step: number
}

export const Route = createFileRoute('/')({
  // Keeping the step in the URL makes browser back/forward walk the form.
  validateSearch: (search: Record<string, unknown>): SurveySearch => ({
    step: Math.max(0, Number(search.step ?? 0) || 0),
  }),
  component: SurveyPage,
})

function SurveyPage() {
  const { step } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: schema, isPending, error } = useSurveySchema(EDITION)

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

  if (isPending) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (error || !schema) {
    return (
      <Alert variant="destructive">
        <AlertTitle>The survey could not be loaded</AlertTitle>
        <AlertDescription>
          Please try again shortly. If this keeps happening, let us know.
        </AlertDescription>
      </Alert>
    )
  }

  if (schema.status !== 'open') {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-2xl">{schema.title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            {schema.status === 'closed'
              ? 'This survey has closed. Thank you to everyone who took part — the report is on its way.'
              : 'This survey is not open yet. Please check back soon.'}
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-8">
      <header className="grid gap-1">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{schema.title}</h1>
        <p className="text-sm text-muted-foreground">
          An anonymous look at how we build for the web in Davao.
        </p>
      </header>

      <SurveyForm
        schema={schema}
        step={step}
        onStepChange={(next) => navigate({ search: { step: next }, replace: false })}
      />
    </div>
  )
}
