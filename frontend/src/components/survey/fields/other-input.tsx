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
      // Indented to read as belonging to the option above it.
      className="ml-7 w-[calc(100%-1.75rem)]"
    />
  )
}
