import {
  queryOptions,
  useMutation,
  useQuery,
  type UseMutationResult,
} from '@tanstack/react-query'

import {
  fetchEditionRelease,
  fetchResultsEditions,
  submitNotifySignup,
  type NotifySubmitError,
} from '@/lib/results-api'
import type {
  EditionReleasePayload,
  EditionReleaseSummary,
  NotifyPayload,
  NotifyResult,
} from '@/lib/results-schema'

export const resultsKeys = {
  all: ['results'] as const,
  editions: () => [...resultsKeys.all, 'editions'] as const,
  release: (edition: string, version?: string) =>
    [...resultsKeys.all, 'release', edition, version ?? 'latest'] as const,
}

async function loadEditionsWithDevPreview(): Promise<EditionReleaseSummary[]> {
  try {
    const editions = await fetchResultsEditions()
    if (editions.length > 0) return editions
    if (import.meta.env.DEV && import.meta.env.VITE_REPORT_PREVIEW === 'synthetic') {
      const demo = await import('@/lib/results-demo')
      return [demo.SYNTHETIC_DEMO_SUMMARY]
    }
    return []
  } catch (error) {
    if (import.meta.env.DEV && import.meta.env.VITE_REPORT_PREVIEW === 'synthetic') {
      const demo = await import('@/lib/results-demo')
      return [demo.SYNTHETIC_DEMO_SUMMARY]
    }
    throw error
  }
}

async function loadReleaseWithDevPreview(
  edition: string,
  version?: string,
): Promise<EditionReleasePayload> {
  try {
    return await fetchEditionRelease(edition, version)
  } catch (error) {
    if (
      import.meta.env.DEV &&
      import.meta.env.VITE_REPORT_PREVIEW === 'synthetic' &&
      edition === '2026' &&
      (!version || version === 'v1')
    ) {
      const demo = await import('@/lib/results-demo')
      return demo.SYNTHETIC_DEMO_RELEASE
    }
    throw error
  }
}

export function resultsEditionsQueryOptions() {
  return queryOptions<EditionReleaseSummary[]>({
    queryKey: resultsKeys.editions(),
    queryFn: loadEditionsWithDevPreview,
    staleTime: 5 * 60 * 1000,
    retry: typeof window === 'undefined' ? false : 1,
  })
}

export function editionReleaseQueryOptions(edition: string, version?: string) {
  return queryOptions<EditionReleasePayload>({
    queryKey: resultsKeys.release(edition, version),
    queryFn: () => loadReleaseWithDevPreview(edition, version),
    staleTime: 10 * 60 * 1000,
    retry: (failureCount, error) => {
      if (typeof window === 'undefined') return false
      const status = (error as { status?: number }).status
      return status === 404 ? false : failureCount < 1
    },
  })
}

export function useResultsEditions() {
  return useQuery(resultsEditionsQueryOptions())
}

export function useEditionRelease(edition: string, version?: string) {
  return useQuery({
    ...editionReleaseQueryOptions(edition, version),
    enabled: Boolean(edition),
  })
}

export function useNotifySignup(): UseMutationResult<
  NotifyResult,
  NotifySubmitError,
  NotifyPayload
> {
  return useMutation<NotifyResult, NotifySubmitError, NotifyPayload>({
    mutationFn: submitNotifySignup,
    retry: false,
  })
}
