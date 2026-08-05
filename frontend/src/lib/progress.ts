/**
 * How far through the survey somebody is.
 *
 * The old bar was `(stepIndex + 1) / sections`, which lied in both directions:
 * one consent checkbox bought 17%, then thirteen questions bought nothing at
 * all until Next was pressed. A bar that visibly stalls through the longest
 * stretch of an instrument is worse than no bar — the meta-analytic finding
 * (Villar, Callegaro & Yang 2013) is that constant indicators do not reduce
 * drop-off and only fast-to-slow ones do.
 *
 * So a section is worth a fixed share of the bar, and answering questions fills
 * that share continuously. Short sections early still move fast, which is the
 * shape that helps; long sections no longer freeze.
 */

export interface StepProgress {
  /** 0-100, for the overall bar and for aria-valuenow. */
  percent: number
  /** 0-1 fill for each section, in order. */
  fills: number[]
}

export function stepProgress({
  sections,
  index,
  answered,
  total,
  complete = false,
}: {
  /** How many sections the edition has. */
  sections: number
  /** Zero-based index of the step on screen. */
  index: number
  /** Visible questions answered on this step. */
  answered: number
  /** Visible questions on this step. */
  total: number
  /** Set once the survey is submitted, so the bar reads full. */
  complete?: boolean
}): StepProgress {
  const count = Math.max(sections, 1)
  const current = Math.min(Math.max(index, 0), count - 1)

  // A step with nothing to answer — every question hidden by `showWhen` — is
  // already as done as it can be, so it fills rather than pinning the bar.
  const fraction = complete ? 1 : total <= 0 ? 1 : clamp01(answered / total)

  const fills = Array.from({ length: count }, (_, i) => {
    if (complete || i < current) return 1
    if (i > current) return 0
    return fraction
  })

  const percent = (fills.reduce((sum, fill) => sum + fill, 0) / count) * 100
  return { percent, fills }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(Math.max(value, 0), 1)
}
