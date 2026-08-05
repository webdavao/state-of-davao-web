import type { Option } from '@/lib/survey-schema'

/** Below this, a single column is not long enough to be worth splitting. */
const MIN_OPTIONS_FOR_COLUMNS = 7

/** Beyond this a label wraps in a half-width cell, which scans worse. */
const MAX_LABEL_FOR_COLUMNS = 34

/** Whether an option list should go two-up above `sm`. */
export function shouldColumnise(options: Option[]): boolean {
  if (options.length < MIN_OPTIONS_FOR_COLUMNS) return false
  return options.every((option) => option.label.length <= MAX_LABEL_FOR_COLUMNS)
}
