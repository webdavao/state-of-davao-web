import { Prose } from '@/components/prose'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Label } from '@/components/ui/label'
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
}

/**
 * Renders one question: the chrome every question shares (lead, label, help,
 * error) plus whichever control the question's type maps to.
 *
 * Field components only render their control — labelling, help text and error
 * wiring live here so all eight types stay consistent and a new type only has
 * to implement the input itself.
 */
export function QuestionRenderer({
  question,
  value,
  onChange,
  otherText,
  onOtherChange,
  error,
}: QuestionRendererProps) {
  const renderer = getFieldRenderer(question.type)

  const errorId = error ? `${question.key}-error` : undefined
  const helpId = question.help ? `${question.key}-help` : undefined
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined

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
        />
      ) : (
        // The schema is served at runtime and can name a type this build does
        // not know. Say so plainly rather than crashing the whole step.
        <Alert variant="destructive">
          <AlertDescription>
            This question can’t be shown in your browser yet. Please refresh, or
            skip ahead and let us know if it keeps happening.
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
