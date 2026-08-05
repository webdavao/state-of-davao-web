import type { ReactElement } from 'react'

import { Prose } from '@/components/prose'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { AnswerValue, Question } from '@/lib/survey-schema'

interface FieldProps {
  question: Question
  value: AnswerValue | undefined
  onChange: (value: AnswerValue | undefined) => void
  error?: string
  /** Marks the control as invalid for assistive tech. */
  describedBy?: string
}

function SingleChoiceField({ question, value, onChange, describedBy }: FieldProps) {
  return (
    <RadioGroup
      value={typeof value === 'string' ? value : ''}
      onValueChange={(next) => onChange(next)}
      aria-describedby={describedBy}
      className="gap-2"
    >
      {question.options?.map((option) => (
        <Label
          key={option.key}
          htmlFor={`${question.key}-${option.key}`}
          className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-3 font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent"
        >
          <RadioGroupItem
            id={`${question.key}-${option.key}`}
            value={option.key}
            className="mt-0.5"
          />
          <span className="text-sm leading-snug">{option.label}</span>
        </Label>
      ))}
    </RadioGroup>
  )
}

function MultiChoiceField({ question, value, onChange, describedBy }: FieldProps) {
  const selected = Array.isArray(value) ? value : []
  const atLimit = question.maxSelect !== undefined && selected.length >= question.maxSelect

  const toggle = (key: string, checked: boolean) => {
    const next = checked ? [...selected, key] : selected.filter((k) => k !== key)
    onChange(next.length ? next : undefined)
  }

  return (
    <div className="grid gap-2" aria-describedby={describedBy}>
      {question.maxSelect !== undefined && (
        <p className="text-xs text-muted-foreground">
          {selected.length} of {question.maxSelect} selected
        </p>
      )}
      {question.options?.map((option) => {
        const checked = selected.includes(option.key)
        // Blocking further ticks communicates the cap better than rejecting the
        // whole step after the fact.
        const disabled = !checked && atLimit
        return (
          <Label
            key={option.key}
            htmlFor={`${question.key}-${option.key}`}
            className={cn(
              'flex items-start gap-3 rounded-md border border-input p-3 font-normal transition-colors',
              disabled
                ? 'cursor-not-allowed opacity-50'
                : 'cursor-pointer hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent',
            )}
          >
            <Checkbox
              id={`${question.key}-${option.key}`}
              checked={checked}
              disabled={disabled}
              onCheckedChange={(next) => toggle(option.key, next === true)}
              className="mt-0.5"
            />
            <span className="text-sm leading-snug">{option.label}</span>
          </Label>
        )
      })}
    </div>
  )
}

function BooleanField({ question, value, onChange, describedBy }: FieldProps) {
  return (
    <Label
      htmlFor={question.key}
      className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-3 font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent"
    >
      <Checkbox
        id={question.key}
        checked={value === true}
        onCheckedChange={(next) => onChange(next === true ? true : undefined)}
        aria-describedby={describedBy}
        className="mt-0.5"
      />
      <span className="text-sm leading-snug">{question.title}</span>
    </Label>
  )
}

function ScaleField({ question, value, onChange, describedBy }: FieldProps) {
  const { min = 1, max = 5, minLabel, maxLabel } = question.scale ?? {}
  const points = Array.from({ length: max - min + 1 }, (_, i) => min + i)

  return (
    <div className="grid gap-2" aria-describedby={describedBy}>
      <div className="flex flex-wrap gap-2">
        {points.map((point) => {
          const active = Number(value) === point
          return (
            <button
              key={point}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? undefined : point)}
              className={cn(
                'h-11 w-11 rounded-md border text-sm font-medium transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input hover:bg-accent',
              )}
            >
              {point}
            </button>
          )
        })}
      </div>
      {(minLabel || maxLabel) && (
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  )
}

function MatrixField({ question, value, onChange, describedBy }: FieldProps) {
  const picked = (value ?? {}) as Record<string, string | string[]>
  const rows = question.rows ?? []
  const columns = question.columns ?? []

  const set = (rowKey: string, columnKey: string) => {
    const next = { ...picked }
    if (next[rowKey] === columnKey) delete next[rowKey]
    else next[rowKey] = columnKey
    onChange(Object.keys(next).length ? next : undefined)
  }

  return (
    <div className="grid gap-4" aria-describedby={describedBy}>
      {/* Wide screens: a real grid, so columns can be compared down the page. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-40 p-2 text-left font-medium" />
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="p-2 align-bottom text-xs font-medium text-muted-foreground"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t">
                <th scope="row" className="p-2 text-left font-medium">
                  {row.label}
                </th>
                {columns.map((column) => (
                  <td key={column.key} className="p-2 text-center">
                    <input
                      type="radio"
                      name={`${question.key}-${row.key}`}
                      checked={picked[row.key] === column.key}
                      onChange={() => set(row.key, column.key)}
                      aria-label={`${row.label}: ${column.label}`}
                      className="size-4 accent-primary"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Narrow screens: one labelled group per row — a 6x5 grid is unusable. */}
      <div className="grid gap-4 md:hidden">
        {rows.map((row) => (
          <fieldset key={row.key} className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{row.label}</legend>
            {columns.map((column) => (
              <Label
                key={column.key}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-2.5 font-normal has-[:checked]:border-primary has-[:checked]:bg-accent"
              >
                <input
                  type="radio"
                  name={`${question.key}-${row.key}-mobile`}
                  checked={picked[row.key] === column.key}
                  onChange={() => set(row.key, column.key)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span className="text-sm leading-snug">{column.label}</span>
              </Label>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  )
}

function TextField({ question, value, onChange, describedBy }: FieldProps) {
  const text = typeof value === 'string' ? value : ''
  const common = {
    id: question.key,
    value: text,
    'aria-describedby': describedBy,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value || undefined),
  }

  if (question.type === 'long_text') {
    return <Textarea {...common} rows={5} />
  }
  if (question.type === 'email') {
    return <Input {...common} type="email" inputMode="email" placeholder="you@example.com" />
  }
  return <Input {...common} type="text" />
}

const RENDERERS: Record<Question["type"], (props: FieldProps) => ReactElement> = {
  single_choice: SingleChoiceField,
  multi_choice: MultiChoiceField,
  boolean: BooleanField,
  scale: ScaleField,
  matrix: MatrixField,
  text: TextField,
  long_text: TextField,
  email: TextField,
}

export function QuestionField(props: FieldProps) {
  const { question, error } = props
  const errorId = error ? `${question.key}-error` : undefined
  const helpId = question.help ? `${question.key}-help` : undefined
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined

  const Renderer = RENDERERS[question.type]

  return (
    <div className="grid gap-3 scroll-mt-24" id={`q-${question.key}`}>
      {question.lead && (
        <div className="mt-2 border-t pt-6 first:mt-0 first:border-0 first:pt-0">
          {question.lead.title && (
            <h3 className="font-heading text-lg font-semibold">{question.lead.title}</h3>
          )}
          {question.lead.body && <Prose className="mt-2">{question.lead.body}</Prose>}
        </div>
      )}

      {/* A boolean renders its own label beside the checkbox. */}
      {question.type !== 'boolean' && (
        <div className="grid gap-1.5">
          {/* shadcn's Label is a flex row, so the title and its asterisk have to
              be one flex item or the asterisk is pushed away on wrapped text. */}
          <Label htmlFor={question.key} className="text-base leading-snug font-medium">
            <span>
              {question.title}
              {question.required && (
                <span className="text-destructive" aria-label="required">
                  {' *'}
                </span>
              )}
            </span>
          </Label>
          {question.help && (
            <Prose className="text-xs" >{question.help}</Prose>
          )}
        </div>
      )}

      <Renderer {...props} describedBy={describedBy} />

      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
