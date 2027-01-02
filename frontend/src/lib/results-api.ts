import { ClientResponseError } from 'pocketbase'

import { pb } from './pocketbase'
import type {
  EditionReleasePayload,
  EditionReleaseSummary,
  NotifyPayload,
  NotifyResult,
} from './results-schema'

export class NotifySubmitError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string>

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'NotifySubmitError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export async function fetchResultsEditions(): Promise<EditionReleaseSummary[]> {
  const res = await pb.send<{ editions: EditionReleaseSummary[] }>('/api/results/editions', {
    method: 'GET',
    requestKey: null,
  })
  return Array.isArray(res?.editions) ? res.editions : []
}

export async function fetchEditionRelease(
  edition: string,
  version?: string,
): Promise<EditionReleasePayload> {
  const query = version ? `?version=${encodeURIComponent(version)}` : ''
  return pb.send<EditionReleasePayload>(`/api/results/${encodeURIComponent(edition)}${query}`, {
    method: 'GET',
    requestKey: null,
  })
}

export async function submitNotifySignup(payload: NotifyPayload): Promise<NotifyResult> {
  try {
    return await pb.send<NotifyResult>('/api/survey/notify', {
      method: 'POST',
      body: payload,
    })
  } catch (error) {
    if (error instanceof ClientResponseError) {
      const data = (error.response as { data?: unknown } | undefined)?.data
      const fieldErrors: Record<string, string> = {}
      if (data && typeof data === 'object') {
        for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
          if (value && typeof value === 'object' && 'message' in value) {
            fieldErrors[key] = String((value as { message: unknown }).message)
          }
        }
      }
      throw new NotifySubmitError(
        error.response?.message || 'Could not save your email right now. Please try again.',
        error.status,
        fieldErrors,
      )
    }
    throw error
  }
}
