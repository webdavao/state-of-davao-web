import type { Option } from '@/lib/survey-schema'

/** Above this, a single column of options is mostly scrolling. */
const MIN_OPTIONS_FOR_COLUMNS = 7

/** Beyond this a label wraps in a half-width cell, which looks broken. */
const MAX_LABEL_FOR_COLUMNS = 34

/**
 * Whether an option list should go two-up on wider screens.
 *
 * Thirteen languages or fourteen industries stacked full-width push the later
 * options below the fold, and an option nobody scrolls to is an option nobody
 * picks — the primacy effect that makes long visual lists worth shortening in
 * the first place. Two columns fit most of these lists in one screenful.
 *
 * Long labels stay single-column: a wrapped label in a half-width cell is
 * harder to scan than a longer list of unwrapped ones.
 */
export function shouldColumnise(options: Option[]): boolean {
  if (options.length < MIN_OPTIONS_FOR_COLUMNS) return false
  return options.every((option) => option.label.length <= MAX_LABEL_FOR_COLUMNS)
}
