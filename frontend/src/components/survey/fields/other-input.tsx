import { Input } from '@/components/ui/input'
import { OTHER_MAX_LENGTH } from '@/lib/survey-schema'

/**
 * The text box revealed when a respondent picks "Other".
 *
 * Shared by the single- and multi-select fields so the two behave identically:
 * same placeholder, same cap, same auto-focus on reveal.
 */
export function OtherInput({
  id,
  value,
  onChange,
  autoFocus,
}: {
  id: string
  value: string
  onChange: (text: string | undefined) => void
  autoFocus?: boolean
}) {
  return (
    <Input
      id={id}
      type="text"
      value={value}
      autoFocus={autoFocus}
      maxLength={OTHER_MAX_LENGTH}
      placeholder="Please specify"
      aria-label="Other, please specify"
      onChange={(e) => onChange(e.target.value || undefined)}
      // Full width and directly under the list. It used to be indented under
      // its own option, which does not survive the two-column option layout —
      // and since "Other" is always the last option, adjacency plus the
      // autofocus already say what the indent was saying.
      className="w-full"
    />
  )
}
