import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resetAnalytics, setAnalyticsProvider, track } from './index'

describe('analytics answer-content guard', () => {
  beforeEach(() => {
    resetAnalytics()
    vi.unstubAllEnvs()
  })

  it('throws in dev when an event carries non-identifier answer content', () => {
    const seen: unknown[] = []
    setAnalyticsProvider({ track: (name, params) => seen.push({ name, params }) })

    track({ name: 'step_completed', edition: '2026', section: 'about_you', index: 1 })
    expect(seen).toHaveLength(1)

    expect(() =>
      track({
        name: 'step_completed',
        edition: '2026',
        section: 'The biggest challenge is hiring',
        index: 1,
      }),
    ).toThrow(/section=/)

    expect(() =>
      track({
        name: 'step_validation_failed',
        edition: '2026',
        section: 'x',
        index: 0,
        questions: ['ok_key', 'i typed this answer'],
      }),
    ).toThrow(/questions=/)

    expect(seen).toHaveLength(1)
  })

  it('drops offending events silently in production without delivering them', () => {
    vi.stubEnv('DEV', false)
    const seen: unknown[] = []
    setAnalyticsProvider({ track: (name, params) => seen.push({ name, params }) })

    track({ name: 'step_completed', edition: '2026', section: 'about_you', index: 1 })
    expect(() =>
      track({
        name: 'step_completed',
        edition: '2026',
        section: 'The biggest challenge is hiring',
        index: 1,
      }),
    ).not.toThrow()
    expect(() =>
      track({
        name: 'step_validation_failed',
        edition: '2026',
        section: 'x',
        index: 0,
        questions: ['ok_key', 'i typed this answer'],
      }),
    ).not.toThrow()

    expect(seen).toHaveLength(1)
  })
})
