import PocketBase, { BaseAuthStore, ClientResponseError } from 'pocketbase'

import type {
  EditionSchema,
  EditionSummary,
  FieldErrors,
  SubmitPayload,
  SubmitResult,
} from './survey-schema'

// Must be "/" and not "": the SDK treats a base URL as origin-relative only
// when it starts with a slash. Given "" it appends window.location.pathname, so
// a request from /survey goes to /survey/api/... and the SPA fallback answers
// with index.html.
// On the server (Goja / Node SSR), always use "/" with an in-memory
// BaseAuthStore so we never touch localStorage or bypass the in-process API.
export const pb =
  typeof window === 'undefined'
    ? new PocketBase('/', new BaseAuthStore())
    : new PocketBase(import.meta.env.VITE_POCKETBASE_URL || '/')

/**
 * PocketBase nests per-question reasons as `data: { <key>: { code, message } }`.
 * The codes are stable and the messages are not, so switch on `fieldErrors`
 * keys rather than parsing prose.
 */
export class SurveySubmitError extends Error {
  readonly fieldErrors: FieldErrors
  readonly status: number

  constructor(message: string, fieldErrors: FieldErrors, status: number) {
    super(message)
    this.name = 'SurveySubmitError'
    this.fieldErrors = fieldErrors
    this.status = status
  }
}

function unwrapFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = (error.response as { data?: unknown } | undefined)?.data
  if (!data || typeof data !== 'object') return {}

  const out: FieldErrors = {}
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (value && typeof value === 'object' && 'message' in value) {
      out[key] = String((value as { message: unknown }).message)
    }
  }
  return out
}

export async function fetchEditions(): Promise<EditionSummary[]> {
  const res = await pb.send<{ editions: EditionSummary[] }>('/api/survey/editions', {
    method: 'GET',
    requestKey: null,
  })
  return res.editions
}

export async function fetchSchema(edition: string): Promise<EditionSchema> {
  return pb.send<EditionSchema>(`/api/survey/schema/${encodeURIComponent(edition)}`, {
    method: 'GET',
    requestKey: null,
  })
}

export async function submitSurvey(payload: SubmitPayload): Promise<SubmitResult> {
  try {
    return await pb.send<SubmitResult>('/api/survey/submit', {
      method: 'POST',
      body: { source: 'web', ...payload },
    })
  } catch (error) {
    if (error instanceof ClientResponseError) {
      throw new SurveySubmitError(
        error.response?.message || 'The submission could not be saved.',
        unwrapFieldErrors(error),
        error.status,
      )
    }
    throw error
  }
}
