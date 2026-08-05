import { useMutation, useQuery, type UseMutationResult } from '@tanstack/react-query'

import { fetchEditions, fetchSchema, submitSurvey, type SurveySubmitError } from '@/lib/pocketbase'
import type { EditionSchema, EditionSummary, SubmitPayload, SubmitResult } from '@/lib/survey-schema'

export const surveyKeys = {
  all: ['survey'] as const,
  editions: () => [...surveyKeys.all, 'editions'] as const,
  schema: (edition: string) => [...surveyKeys.all, 'schema', edition] as const,
}

export function useEditions() {
  return useQuery<EditionSummary[]>({
    queryKey: surveyKeys.editions(),
    queryFn: fetchEditions,
    staleTime: 5 * 60 * 1000,
  })
}

export function useSurveySchema(edition: string) {
  return useQuery<EditionSchema>({
    queryKey: surveyKeys.schema(edition),
    queryFn: () => fetchSchema(edition),
    enabled: Boolean(edition),
    // The questions only change on deploy, so there is nothing to refetch for.
    staleTime: Infinity,
    retry: (failureCount, error) => {
      const status = (error as { status?: number }).status
      return status === 404 ? false : failureCount < 2
    },
  })
}

export function useSubmitSurvey(): UseMutationResult<
  SubmitResult,
  SurveySubmitError,
  SubmitPayload
> {
  return useMutation<SubmitResult, SurveySubmitError, SubmitPayload>({
    mutationFn: submitSurvey,
    // A rejected submission is a validation problem, not a transient fault;
    // retrying would just fail the same way.
    retry: false,
  })
}
