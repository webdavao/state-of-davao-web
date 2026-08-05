import { describe, expect, it } from 'vitest'

import { groupByLead } from './question-groups'
import type { Question } from './survey-schema'

function question(key: string, lead?: { title?: string; body?: string }): Question {
  return { key, type: 'text', title: key, required: false, ...(lead ? { lead } : {}) }
}

describe('groupByLead', () => {
  it('opens a new group at every lead', () => {
    const groups = groupByLead([
      question('a'),
      question('b'),
      question('c', { title: 'Second topic' }),
      question('d'),
    ])

    expect(groups.map((group) => group.questions.map((q) => q.key))).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ])
    expect(groups[0].lead).toBeUndefined()
    expect(groups[1].lead?.title).toBe('Second topic')
  })

  it('keeps a lead on the first question as that group’s own heading', () => {
    const groups = groupByLead([question('a', { title: 'Only topic' }), question('b')])

    expect(groups).toHaveLength(1)
    expect(groups[0].lead?.title).toBe('Only topic')
  })

  it('gives back one untitled group when nothing has a lead', () => {
    const groups = groupByLead([question('a'), question('b'), question('c')])

    expect(groups).toHaveLength(1)
    expect(groups[0].lead).toBeUndefined()
    expect(groups[0].questions).toHaveLength(3)
  })

  it('handles a lead on every question', () => {
    const groups = groupByLead([
      question('a', { title: 'One' }),
      question('b', { title: 'Two' }),
      question('c', { title: 'Three' }),
    ])

    expect(groups).toHaveLength(3)
    expect(groups.every((group) => group.questions.length === 1)).toBe(true)
  })

  it('is empty for an empty step', () => {
    expect(groupByLead([])).toEqual([])
  })

  it('keys each group by its first question, so a group survives re-render', () => {
    const groups = groupByLead([question('a'), question('b', { title: 'Next' })])
    expect(groups.map((group) => group.key)).toEqual(['a', 'b'])
  })
})
