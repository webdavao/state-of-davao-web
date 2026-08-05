import { Check } from 'lucide-react'

import { Prose } from '@/components/prose'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Label } from '@/components/ui/label'
import { isBlank } from '@/lib/answers'
import type { AnswerValue, Question } from '@/lib/survey-schema'

import { getFieldRenderer } from './fields'

interface QuestionRendererProps {
  question: Question
  value: AnswerValue | undefined
  onChange: (value: AnswerValue | undefined) => void
  /** Write-in text for questions with `allowOther`; lives under its own key. */
  otherText?: string
  onOtherChange?: (text: string | undefined) => void
  error?: string
  /** Position within the step, 1-based. Omitted outside a stepped form. */
  number?: number
  /** How many questions the step is showing. */
  total?: number
}

/**
 * Renders one question: the chrome every question shares (position, label,
 * help, answered state, error) plus whichever control the question's type maps
 * to.
 *
 * Field components only render their control — labelling, help text and error
 * wiring live here so all eight types stay consistent and a new type only has
 * to implement the input itself. The `lead` block is not rendered here: it
 * marks a sub-topic boundary, so `QuestionGroup` owns it and renders it once
 * for the run of questions it opens.
 */
export function QuestionRenderer({
  question,
  value,
  onChange,
  otherText,
  onOtherChange,
  error,
  number,
  total,
}: QuestionRendererProps) {
  const renderer = getFieldRenderer(question.type)

  const errorId = error ? `${question.key}-error` : undefined
  const helpId = question.help ? `${question.key}-help` : undefined
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined
  const answered = !isBlank(value)
  // "1 / 1" is noise: on a one-question step the position is not in doubt.
  const showNumber = number !== undefined && (total ?? 0) > 1

  return (
    // scroll-mt clears the sticky progress bar, so a question jumped to from
    // the error summary does not land underneath it.
    <div className="grid scroll-mt-28 gap-3" id={`q-${question.key}`}>
      {(showNumber || answered) && (
        <div className="flex items-center justify-between gap-3">
          {showNumber && (
            <p className="text-xs font-medium text-muted-foreground tabular-nums">
              <span className="sr-only">Question </span>
              {number}
              <span aria-hidden="true"> / </span>
              <span className="sr-only"> of </span>
              {total}
            </p>
          )}
          {/* Almost every question here is optional, so a skipped one and a
              missed one look identical without this. */}
          {answered && (
            <p className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
              <Check aria-hidden="true" className="size-3.5" />
              <span className="sr-only">Answered</span>
            </p>
          )}
        </div>
      )}

      {!renderer?.ownLabel && (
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
            <Prose id={helpId} className="text-xs">
              {question.help}
            </Prose>
          )}
        </div>
      )}

      {renderer ? (
        <renderer.Field
          question={question}
          value={value}
          onChange={onChange}
          otherText={otherText}
          onOtherChange={onOtherChange}
          describedBy={describedBy}
          invalid={Boolean(error)}
        />
      ) : (
        // The schema is served at runtime and can name a type this build does
        // not know. Say so plainly rather than crashing the whole step.
        <Alert variant="destructive">
          <AlertDescription>
            This question can’t be shown in your browser yet. Please refresh, or skip ahead and let
            us know if it keeps happening.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
