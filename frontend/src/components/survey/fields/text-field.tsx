import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

import type { FieldProps } from './types'

/** Serves `text`, `long_text` and `email` — same control, different affordances. */
export function TextField({ question, value, onChange, describedBy, invalid }: FieldProps) {
  const text = typeof value === 'string' ? value : ''
  const common = {
    id: question.key,
    value: text,
    'aria-describedby': describedBy,
    'aria-invalid': invalid || undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value || undefined),
  }

  // Sized to invite more than a line, and grows rather than scrolls.
  if (question.type === 'long_text') {
    return <Textarea {...common} rows={5} className="min-h-32 field-sizing-content" />
  }
  if (question.type === 'email') {
    return (
      <Input
        {...common}
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="you@example.com"
        className="h-11"
      />
    )
  }
  return <Input {...common} type="text" className="h-11" />
}
