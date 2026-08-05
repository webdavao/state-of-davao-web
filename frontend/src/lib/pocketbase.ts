import PocketBase, { ClientResponseError } from 'pocketbase'

import type {
  EditionSchema,
  EditionSummary,
  FieldErrors,
  SubmitPayload,
  SubmitResult,
} from './survey-schema'

// "/" means same origin, which is what both deployments look like: in dev Vite
// proxies /api to PocketBase, and in production PocketBase serves the built app
// itself. Override for a separately hosted backend.
//
// It must be "/" and not "": the SDK only treats a base URL as origin-relative
// when it starts with a slash. Given "" it appends window.location.pathname
// instead, so a request from /survey goes to /survey/api/... — which the SPA
// fallback answers with index.html, and the app decides the edition is not
// open. Harmless while every page lived at /, and invisible until one did not.
export const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL || '/')

/**
 * A failed submission, with the backend's per-question reasons unwrapped.
 *
 * PocketBase nests them as `data: { <question_key>: { code, message } }`; the
 * codes are stable and the messages are not, so callers should switch on
 * `fieldErrors` keys rather than parse prose.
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
  })
  return res.editions
}

export async function fetchSchema(edition: string): Promise<EditionSchema> {
  return pb.send<EditionSchema>(`/api/survey/schema/${encodeURIComponent(edition)}`, {
    method: 'GET',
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
