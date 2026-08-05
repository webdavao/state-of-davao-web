import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

import type { FieldProps } from './types'

/** Serves `text`, `long_text` and `email` — same control, different affordances. */
export function TextField({ question, value, onChange, describedBy }: FieldProps) {
  const text = typeof value === 'string' ? value : ''
  const common = {
    id: question.key,
    value: text,
    'aria-describedby': describedBy,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value || undefined),
  }

  if (question.type === 'long_text') return <Textarea {...common} rows={5} />
  if (question.type === 'email') {
    return <Input {...common} type="email" inputMode="email" placeholder="you@example.com" />
  }
  return <Input {...common} type="text" />
}
