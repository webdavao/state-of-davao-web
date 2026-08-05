/**
 * The selectable-option surface, shared by every field that has options.
 *
 * One definition rather than four copies of the same class string: these sit
 * next to each other on the same step, so a difference between them reads as a
 * different kind of control rather than as a styling slip.
 *
 * Selection doubles the border with a ring instead of thickening it, which
 * would reflow the label by a pixel on every click.
 */
const BASE =
  'flex items-start gap-3 rounded-md border border-input bg-card p-3 font-normal transition-colors'

const SELECTABLE = 'cursor-pointer hover:border-ring/50 hover:bg-accent'

/** Radix controls, which report state on the item rather than on an input. */
export const OPTION_CARD = `${BASE} ${SELECTABLE} has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent has-[[data-state=checked]]:ring-1 has-[[data-state=checked]]:ring-primary`

/** The matrix, which uses real radios so the whole cell can be the target. */
export const OPTION_CARD_NATIVE = `${BASE} ${SELECTABLE} has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:ring-1 has-[:checked]:ring-primary`

/** Past a `maxSelect` cap: still legible, visibly not clickable. */
export const OPTION_CARD_DISABLED = `${BASE} cursor-not-allowed opacity-50`
