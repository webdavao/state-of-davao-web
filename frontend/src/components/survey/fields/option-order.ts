import { OTHER_OPTION_KEY } from '@/lib/survey-schema'
import type { Option, Question } from '@/lib/survey-schema'

/**
 * Per-respondent option order for questions marked `shuffle`.
 *
 * A visually presented list produces primacy bias: respondents read the top of
 * it, take the first acceptable answer and stop. On an alphabetical list of
 * local communities that hands a systematic advantage to whoever sorts first,
 * and on a "pick up to 3" it decides which three. Randomising per respondent
 * does not remove the satisficing, but it stops it landing on the same options
 * every time, which is what makes the aggregate readable.
 *
 * No record of the order a respondent saw is kept or needed: the bias cancels
 * in aggregate, and storing it would be one more thing tied to a response.
 */

/**
 * One seed per page load, so the order is stable across re-renders — a list
 * that reshuffles on every keystroke cannot be answered — and different for
 * the next respondent, which is the entire point.
 */
let sessionSeed = Math.floor(Math.random() * 0x100000000)

/** Pins the order. For tests and stories, where a stable DOM is the point. */
export function setOptionOrderSeed(seed: number): void {
  sessionSeed = seed >>> 0
}

function seedFor(questionKey: string): number {
  // FNV-1a over the key, mixed with the session seed: two questions on the same
  // page get independent orders, and the same question is stable within a page.
  let h = (2166136261 ^ sessionSeed) >>> 0
  for (let i = 0; i < questionKey.length; i++) {
    h = (h ^ questionKey.charCodeAt(i)) >>> 0
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(items: T[], seed: number): T[] {
  const out = items.slice()
  const random = mulberry32(seed)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Shuffles `items` when the question asks for it, holding pinned entries at the
 * end in their authored order. Anything appended after this — the write-in —
 * stays last regardless.
 */
function ordered(question: Question, items: Option[]): Option[] {
  if (!question.shuffle) return items
  const pinned = items.filter((item) => item.pin)
  const rest = items.filter((item) => !item.pin)
  return [...shuffle(rest, seedFor(question.key)), ...pinned]
}

/**
 * The options to render, write-in included.
 *
 * The write-in is appended after ordering, so it is last on every question that
 * has one: it is the way out of the list, and a way out in the middle of the
 * list is not one.
 */
export function presentedOptions(question: Question): Option[] {
  const options = ordered(question, question.options ?? [])
  if (!question.allowOther) return options
  return [...options, { key: OTHER_OPTION_KEY, label: question.otherLabel ?? 'Other' }]
}

/**
 * The matrix rows to render.
 *
 * Rows only. Columns are a sentiment scale, and shuffling an ordered scale
 * destroys the ordering that makes it mean anything.
 */
export function presentedRows(question: Question): Option[] {
  return ordered(question, question.rows ?? [])
}
