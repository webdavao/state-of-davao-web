import {
  queryOptions,
  useMutation,
  useQuery,
  type UseMutationResult,
} from '@tanstack/react-query'

import { fetchEditions, fetchSchema, submitSurvey, type SurveySubmitError } from '@/lib/pocketbase'
import type { EditionSchema, EditionSummary, SubmitPayload, SubmitResult } from '@/lib/survey-schema'

export const surveyKeys = {
  all: ['survey'] as const,
  editions: () => [...surveyKeys.all, 'editions'] as const,
  schema: (edition: string) => [...surveyKeys.all, 'schema', edition] as const,
}

export function editionsQueryOptions() {
  return queryOptions<EditionSummary[]>({
    queryKey: surveyKeys.editions(),
    queryFn: fetchEditions,
    staleTime: 5 * 60 * 1000,
    retry: typeof window === 'undefined' ? false : 1,
  })
}

export function surveySchemaQueryOptions(edition: string) {
  return queryOptions<EditionSchema>({
    queryKey: surveyKeys.schema(edition),
    queryFn: () => fetchSchema(edition),
    // The questions only change on deploy, so there is nothing to refetch for.
    staleTime: Infinity,
    retry: (failureCount, error) => {
      if (typeof window === 'undefined') return false
      const status = (error as { status?: number }).status
      return status === 404 ? false : failureCount < 2
    },
  })
}

export function useEditions() {
  return useQuery(editionsQueryOptions())
}

export function useSurveySchema(edition: string) {
  return useQuery({
    ...surveySchemaQueryOptions(edition),
    enabled: Boolean(edition),
  })
}

export function useSubmitSurvey(): UseMutationResult<
  SubmitResult,
  SurveySubmitError,
  SubmitPayload
> {
  return useMutation<SubmitResult, SurveySubmitError, SubmitPayload>({
    mutationFn: submitSurvey,
    // A rejection is a validation problem, not a transient fault.
    retry: false,
  })
}
