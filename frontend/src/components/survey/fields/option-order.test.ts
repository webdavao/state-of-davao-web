import { beforeEach, describe, expect, it } from 'vitest'

import type { Question } from '@/lib/survey-schema'

import { presentedOptions, presentedRows, setOptionOrderSeed } from './option-order'

const q = (over: Partial<Question>): Question => ({
  key: 'languages',
  type: 'multi_choice',
  title: 'Languages',
  required: false,
  options: [
    { key: 'a', label: 'A' },
    { key: 'b', label: 'B' },
    { key: 'c', label: 'C' },
    { key: 'd', label: 'D' },
    { key: 'e', label: 'E' },
    { key: 'none', label: 'None of these', pin: true },
  ],
  ...over,
})

const keys = (question: Question) => presentedOptions(question).map((o) => o.key)

describe('presentedOptions', () => {
  beforeEach(() => setOptionOrderSeed(1))

  it('leaves an unshuffled question in authored order', () => {
    expect(keys(q({}))).toEqual(['a', 'b', 'c', 'd', 'e', 'none'])
  })

  it('reorders a shuffled question without losing or inventing options', () => {
    const shuffled = keys(q({ shuffle: true }))
    expect([...shuffled].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'none'])
    expect(shuffled).not.toEqual(['a', 'b', 'c', 'd', 'e', 'none'])
  })

  it('holds pinned options and the write-in at the end', () => {
    // An escape shuffled into the middle reads as an ordinary option, and a
    // respondent scanning for the way out trips over it.
    const shuffled = keys(q({ shuffle: true, allowOther: true }))
    expect(shuffled.slice(-2)).toEqual(['none', 'other'])
  })

  it('gives two questions different orders under one seed', () => {
    const one = keys(q({ key: 'languages', shuffle: true }))
    const two = keys(q({ key: 'databases', shuffle: true }))
    expect(one).not.toEqual(two)
  })

  it('is stable across calls, so a re-render does not reshuffle', () => {
    const question = q({ shuffle: true })
    expect(keys(question)).toEqual(keys(question))
  })

  it('gives different respondents different orders', () => {
    const question = q({ shuffle: true })
    const first = keys(question)
    setOptionOrderSeed(2)
    expect(keys(question)).not.toEqual(first)
  })
})

describe('presentedRows', () => {
  beforeEach(() => setOptionOrderSeed(1))

  const matrix = q({
    key: 'frontend_frameworks',
    type: 'matrix',
    options: undefined,
    rows: [
      { key: 'react', label: 'React' },
      { key: 'vue', label: 'Vue' },
      { key: 'angular', label: 'Angular' },
      { key: 'svelte', label: 'Svelte' },
    ],
    columns: [
      { key: 'use_again', label: 'Would use again' },
      { key: 'never_heard', label: 'Never heard of it' },
    ],
  })

  it('shuffles rows and never columns', () => {
    const shuffled = { ...matrix, shuffle: true }
    const rows = presentedRows(shuffled).map((r) => r.key)
    expect([...rows].sort()).toEqual(['angular', 'react', 'svelte', 'vue'])
    expect(rows).not.toEqual(['react', 'vue', 'angular', 'svelte'])
    // Columns are an ordered sentiment scale; shuffling one destroys it.
    expect(shuffled.columns?.map((c) => c.key)).toEqual(['use_again', 'never_heard'])
  })
})
