import { Input } from '@/components/ui/input'
import { OTHER_MAX_LENGTH } from '@/lib/survey-schema'

/** Shared by the single- and multi-select fields, so the two cannot drift. */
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
      className="w-full"
    />
  )
}
