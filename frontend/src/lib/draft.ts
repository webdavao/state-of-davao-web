import { isBlank } from './answers'
import { OTHER_OPTION_KEY } from './survey-schema'
import type { Answers } from './survey-schema'

// Device only. Never leaves the browser, and is deleted once a response is
// accepted.

export interface Draft {
  /** Schema version the answers were given against. */
  version: string
  step: number
  answers: Answers
  savedAt: number
}

const KEY_PREFIX = 'sod:draft:'

export function draftKey(edition: string): string {
  return `${KEY_PREFIX}${edition}`
}

/** The slice of Storage this needs — and the seam the tests use. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

// Storage throws on read as well as write when site data is blocked, so every
// path here degrades to no-persistence rather than taking the form down.
function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null
    return window.localStorage ?? null
  } catch {
    return null
  }
}

/** Write-ins are part of the answer above them, so they are not counted twice. */
export function countAnswers(answers: Answers): number {
  return Object.entries(answers).filter(
    ([key, value]) => !key.endsWith(`__${OTHER_OPTION_KEY}`) && !isBlank(value),
  ).length
}

function compact(answers: Answers): Answers {
  const out: Answers = {}
  for (const [key, value] of Object.entries(answers)) {
    if (!isBlank(value)) out[key] = value
  }
  return out
}

function isDraft(value: unknown): value is Draft {
  if (!value || typeof value !== 'object') return false
  const draft = value as Partial<Draft>
  return (
    typeof draft.version === 'string' &&
    typeof draft.step === 'number' &&
    typeof draft.savedAt === 'number' &&
    !!draft.answers &&
    typeof draft.answers === 'object' &&
    !Array.isArray(draft.answers)
  )
}

/**
 * A draft from another schema version is dropped: wording that moved under a
 * key it kept would mix two different questions.
 */
export function readDraft(
  edition: string,
  version: string,
  storage: StorageLike | null = defaultStorage(),
): Draft | null {
  if (!storage) return null

  let raw: string | null
  try {
    raw = storage.getItem(draftKey(edition))
  } catch {
    return null
  }
  if (!raw) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    clearDraft(edition, storage)
    return null
  }

  if (!isDraft(parsed) || parsed.version !== version) {
    clearDraft(edition, storage)
    return null
  }
  if (countAnswers(parsed.answers) === 0) return null

  return parsed
}

/**
 * Clears rather than saves when nothing is answered, or the resume prompt
 * greets someone who only ever looked at step one.
 */
export function writeDraft(
  edition: string,
  draft: Omit<Draft, 'savedAt'> & { savedAt?: number },
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return

  const answers = compact(draft.answers)
  if (countAnswers(answers) === 0) {
    clearDraft(edition, storage)
    return
  }

  try {
    storage.setItem(
      draftKey(edition),
      JSON.stringify({
        version: draft.version,
        step: draft.step,
        answers,
        savedAt: draft.savedAt ?? Date.now(),
      } satisfies Draft),
    )
  } catch {
    // Quota, or storage blocked mid-session. Carry on in memory.
  }
}

export function clearDraft(edition: string, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(draftKey(edition))
  } catch {
    // Nothing worth interrupting the form for.
  }
}
