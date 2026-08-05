import { isBlank } from './answers'
import { OTHER_OPTION_KEY } from './survey-schema'
import type { Answers } from './survey-schema'

/**
 * A part-finished response, kept in the browser.
 *
 * The step already lives in the URL, which made a reload actively misleading:
 * you came back to step 4 with every answer gone. This is the other half of
 * that — answers survive a refresh, a crash, or a tab closed by accident.
 *
 * It never leaves the device. Nothing here is sent anywhere, the survey has no
 * account to sync it to, and it is deleted the moment a response is accepted.
 * That is what keeps it compatible with the anonymity promise rather than a
 * quiet exception to it.
 */

export interface Draft {
  /** The schema version the answers were given against. */
  version: string
  /** Which step the respondent was on. */
  step: number
  answers: Answers
  /** Epoch millis, for showing how old the draft is. */
  savedAt: number
}

const KEY_PREFIX = 'sod:draft:'

export function draftKey(edition: string): string {
  return `${KEY_PREFIX}${edition}`
}

/** The slice of the Storage API this needs — and the seam the tests use. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/**
 * `window.localStorage` when it is usable, otherwise null.
 *
 * Reading the property alone throws in a browser with site data blocked, and
 * Safari's private mode has historically thrown on write instead. Losing a
 * draft is a bad afternoon; taking the survey down over it is worse, so every
 * path here degrades to no-persistence.
 */
function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null
    return window.localStorage ?? null
  } catch {
    return null
  }
}

/**
 * How many questions have an answer.
 *
 * Write-in siblings (`languages__other`) are excluded: they are part of the
 * answer above them, not an answer of their own, and counting them would
 * inflate what the resume prompt reports back to the respondent.
 */
export function countAnswers(answers: Answers): number {
  return Object.entries(answers).filter(
    ([key, value]) => !key.endsWith(`__${OTHER_OPTION_KEY}`) && !isBlank(value),
  ).length
}

/** Strips blanks, so an untouched form does not persist 80 empty keys. */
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
 * The stored draft, or null when there is nothing usable.
 *
 * A draft from a different schema version is dropped rather than offered. The
 * repo's rule is that wording freezes once an edition opens; if it moved
 * anyway, restoring answers given against the old wording would silently mix
 * two different questions under one key — the exact contamination that rule
 * exists to prevent.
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
    // Corrupt or written by something else. Not ours to interpret.
    clearDraft(edition, storage)
    return null
  }

  if (!isDraft(parsed)) {
    clearDraft(edition, storage)
    return null
  }
  if (parsed.version !== version) {
    clearDraft(edition, storage)
    return null
  }
  if (countAnswers(parsed.answers) === 0) return null

  return parsed
}

/**
 * Saves a draft, or clears it when nothing has been answered yet.
 *
 * Writing an empty draft would make the resume prompt appear for somebody who
 * only ever looked at step one, which is a decision to make about nothing.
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
    // Quota exceeded, or storage blocked mid-session. Carry on in memory.
  }
}

export function clearDraft(
  edition: string,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return
  try {
    storage.removeItem(draftKey(edition))
  } catch {
    // Nothing useful to do, and nothing worth interrupting the form for.
  }
}
