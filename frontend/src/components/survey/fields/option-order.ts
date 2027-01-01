import { OTHER_OPTION_KEY } from '@/lib/survey-schema'
import type { Option, Question } from '@/lib/survey-schema'

// Per-respondent option order for questions marked `shuffle`. The order a
// respondent saw is never recorded.

// One seed per page load: stable across re-renders, different next respondent.
export function createRandomOptionSeed(): number {
  return Math.floor(Math.random() * 0x100000000) >>> 0
}

let sessionSeed = createRandomOptionSeed()

/** For tests and stories, where a stable DOM is the point. */
export function setOptionOrderSeed(seed: number): void {
  sessionSeed = seed >>> 0
}

function seedFor(questionKey: string): number {
  // FNV-1a over the key, mixed with the session seed, so two questions on one
  // page get independent orders.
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

/** Pinned entries are held at the end, in their authored order. */
function ordered(question: Question, items: Option[]): Option[] {
  if (!question.shuffle) return items
  const pinned = items.filter((item) => item.pin)
  const rest = items.filter((item) => !item.pin)
  return [...shuffle(rest, seedFor(question.key)), ...pinned]
}

/** The write-in is appended after ordering, so it is always last. */
export function presentedOptions(question: Question): Option[] {
  const options = ordered(question, question.options ?? [])
  if (!question.allowOther) return options
  return [...options, { key: OTHER_OPTION_KEY, label: question.otherLabel ?? 'Other' }]
}

/** Rows only: columns are an ordered scale and are never shuffled. */
export function presentedRows(question: Question): Option[] {
  return ordered(question, question.rows ?? [])
}
