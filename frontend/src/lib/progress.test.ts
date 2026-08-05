import { describe, expect, it } from 'vitest'

import { stepProgress } from './progress'

describe('stepProgress', () => {
  it('gives every section an equal share of the bar', () => {
    const { percent } = stepProgress({ sections: 4, index: 2, answered: 0, total: 5 })
    expect(percent).toBe(50)
  })

  it('fills the current section as questions are answered', () => {
    // The whole point: a thirteen-question step used to buy nothing until Next.
    const at = (answered: number) =>
      stepProgress({ sections: 6, index: 2, answered, total: 13 }).percent

    expect(at(0)).toBeCloseTo(33.33, 1)
    expect(at(13)).toBeCloseTo(50, 1)
    expect(at(6)).toBeGreaterThan(at(0))
    expect(at(6)).toBeLessThan(at(13))
  })

  it('lets a one-question step fill its whole share on the first answer', () => {
    // Short sections early is what keeps the bar from crawling at the start.
    const { percent } = stepProgress({ sections: 6, index: 0, answered: 1, total: 1 })
    expect(percent).toBeCloseTo(100 / 6, 5)
  })

  it('marks passed sections full and later ones empty', () => {
    const { fills } = stepProgress({ sections: 4, index: 1, answered: 1, total: 2 })
    expect(fills).toEqual([1, 0.5, 0, 0])
  })

  it('fills a step with nothing left to answer', () => {
    // Every question hidden by showWhen. Pinning the bar would punish someone
    // for a branch they did not choose.
    const { percent } = stepProgress({ sections: 2, index: 0, answered: 0, total: 0 })
    expect(percent).toBe(50)
  })

  it('reads full once the survey is submitted', () => {
    const { percent, fills } = stepProgress({
      sections: 6,
      index: 5,
      answered: 0,
      total: 3,
      complete: true,
    })
    expect(percent).toBe(100)
    expect(fills).toEqual([1, 1, 1, 1, 1, 1])
  })

  it('never leaves the 0-100 range on out-of-bounds input', () => {
    const cases = [
      { sections: 6, index: -3, answered: 0, total: 4 },
      { sections: 6, index: 99, answered: 4, total: 4 },
      { sections: 6, index: 1, answered: 99, total: 4 },
      { sections: 0, index: 0, answered: 0, total: 0 },
    ]

    for (const input of cases) {
      const { percent } = stepProgress(input)
      expect(percent).toBeGreaterThanOrEqual(0)
      expect(percent).toBeLessThanOrEqual(100)
    }
  })
})
