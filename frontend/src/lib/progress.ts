/**
 * How far through the survey somebody is.
 *
 * A section is worth a fixed share of the bar and answering fills that share,
 * so a long section no longer freezes the bar while a short early one still
 * moves fast. See the progress rule in the project docs for why that shape.
 */

export interface StepProgress {
  /** 0-100, for the bar and for aria-valuenow. */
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
  sections: number
  /** Zero-based index of the step on screen. */
  index: number
  /** Visible questions answered on this step. */
  answered: number
  /** Visible questions on this step. */
  total: number
  complete?: boolean
}): StepProgress {
  const count = Math.max(sections, 1)
  const current = Math.min(Math.max(index, 0), count - 1)

  // A step with everything hidden by `showWhen` is as done as it can be, so it
  // fills rather than pinning the bar.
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
