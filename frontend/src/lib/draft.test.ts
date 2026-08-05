import { describe, expect, it } from 'vitest'

import { clearDraft, countAnswers, draftKey, readDraft, writeDraft, type StorageLike } from './draft'

/**
 * A stand-in for localStorage, so these stay pure units under the node
 * environment the rest of the suite runs in.
 */
function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    size: () => map.size,
    raw: (key: string) => map.get(key),
  }
}

/** Every write path a browser can take when storage is unavailable. */
const throwingStorage: StorageLike = {
  getItem() {
    throw new Error('blocked')
  },
  setItem() {
    throw new Error('blocked')
  },
  removeItem() {
    throw new Error('blocked')
  },
}

describe('countAnswers', () => {
  it('counts only questions that have an answer', () => {
    expect(
      countAnswers({
        languages: ['ts'],
        primary_role: 'frontend',
        job_satisfaction: 4,
        consent: true,
        skipped: undefined as never,
        blank_text: '',
        blank_list: [],
      }),
    ).toBe(4)
  })

  it('does not count a write-in as an answer of its own', () => {
    // languages__other belongs to languages; counting both would tell the
    // respondent they have two answers when they made one choice.
    expect(countAnswers({ languages: ['other'], languages__other: 'Gleam' })).toBe(1)
  })

  it('is zero for an untouched form', () => {
    expect(countAnswers({ a: undefined as never, b: '', c: [] })).toBe(0)
  })
})

describe('writeDraft / readDraft', () => {
  it('round-trips answers and the step', () => {
    const storage = fakeStorage()
    writeDraft(
      '2026',
      { version: '2026.4', step: 2, answers: { languages: ['ts'] }, savedAt: 1000 },
      storage,
    )

    expect(readDraft('2026', '2026.4', storage)).toEqual({
      version: '2026.4',
      step: 2,
      answers: { languages: ['ts'] },
      savedAt: 1000,
    })
  })

  it('strips blanks rather than persisting every empty key', () => {
    const storage = fakeStorage()
    writeDraft(
      '2026',
      { version: '2026.4', step: 0, answers: { consent: true, unanswered: undefined as never } },
      storage,
    )

    expect(readDraft('2026', '2026.4', storage)?.answers).toEqual({ consent: true })
  })

  it('stores nothing when there is nothing answered', () => {
    const storage = fakeStorage()
    writeDraft('2026', { version: '2026.4', step: 0, answers: { a: '' } }, storage)

    expect(storage.size()).toBe(0)
    expect(readDraft('2026', '2026.4', storage)).toBeNull()
  })

  it('clears an existing draft when the form is emptied', () => {
    const storage = fakeStorage()
    writeDraft('2026', { version: '2026.4', step: 1, answers: { consent: true } }, storage)
    writeDraft('2026', { version: '2026.4', step: 1, answers: {} }, storage)

    expect(readDraft('2026', '2026.4', storage)).toBeNull()
  })

  it('keeps editions apart', () => {
    const storage = fakeStorage()
    writeDraft('2026', { version: '1', step: 0, answers: { consent: true } }, storage)

    expect(readDraft('2027', '1', storage)).toBeNull()
    expect(readDraft('2026', '1', storage)).not.toBeNull()
  })
})

describe('readDraft rejects what it should not restore', () => {
  it('drops a draft from a different schema version', () => {
    const storage = fakeStorage()
    writeDraft('2026', { version: '2026.4', step: 1, answers: { consent: true } }, storage)

    // Wording may have moved under a key it kept. Restoring would silently mix
    // answers to two different questions.
    expect(readDraft('2026', '2026.5', storage)).toBeNull()
    expect(storage.size()).toBe(0)
  })

  it('drops unparseable content and cleans up after it', () => {
    const storage = fakeStorage({ [draftKey('2026')]: 'not json' })

    expect(readDraft('2026', '2026.4', storage)).toBeNull()
    expect(storage.size()).toBe(0)
  })

  it('drops well-formed JSON that is not a draft', () => {
    const storage = fakeStorage({ [draftKey('2026')]: JSON.stringify({ hello: 'world' }) })

    expect(readDraft('2026', '2026.4', storage)).toBeNull()
    expect(storage.size()).toBe(0)
  })

  it('does not offer a draft that holds no answers', () => {
    const storage = fakeStorage({
      [draftKey('2026')]: JSON.stringify({
        version: '2026.4',
        step: 3,
        answers: {},
        savedAt: 1,
      }),
    })

    expect(readDraft('2026', '2026.4', storage)).toBeNull()
  })
})

describe('storage that is unavailable', () => {
  it('degrades to no persistence instead of throwing', () => {
    expect(() =>
      writeDraft('2026', { version: '1', step: 0, answers: { consent: true } }, throwingStorage),
    ).not.toThrow()
    expect(() => clearDraft('2026', throwingStorage)).not.toThrow()
    expect(readDraft('2026', '1', throwingStorage)).toBeNull()
  })

  it('treats a missing storage object the same way', () => {
    expect(readDraft('2026', '1', null)).toBeNull()
    expect(() => writeDraft('2026', { version: '1', step: 0, answers: {} }, null)).not.toThrow()
    expect(() => clearDraft('2026', null)).not.toThrow()
  })
})
