import { useCallback, useMemo, useRef, useState } from 'react'

import { Prose } from '@/components/prose'
import { QuestionRenderer } from '@/components/survey/question-renderer'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useAnalytics, useTrackOnce } from '@/hooks/use-analytics'
import { useSubmitSurvey } from '@/hooks/use-survey'
import { pruneHidden, validateSection, visibleQuestions } from '@/lib/answers'
import { otherAnswerKey } from '@/lib/survey-schema'
import type { AnswerValue, Answers, EditionSchema, FieldErrors } from '@/lib/survey-schema'

interface SurveyFormProps {
  schema: EditionSchema
  step: number
  onStepChange: (step: number) => void
}

export function SurveyForm({ schema, step, onStepChange }: SurveyFormProps) {
  const [answers, setAnswers] = useState<Answers>({})
  const [errors, setErrors] = useState<FieldErrors>({})
  const [imageFailed, setImageFailed] = useState(false)
  const submit = useSubmitSurvey()
  const track = useAnalytics()
  // Time-to-complete, measured from when the form first mounted.
  const startedAt = useRef(Date.now())

  const sections = schema.sections
  const index = Math.min(Math.max(step, 0), sections.length - 1)
  const section = sections[index]
  const isLast = index === sections.length - 1
  const questions = useMemo(() => visibleQuestions(section, answers), [section, answers])

  useTrackOnce(`${schema.edition}:${section.key}`, {
    name: 'step_viewed',
    edition: schema.edition,
    section: section.key,
    index,
  })

  const setAnswer = useCallback((key: string, value: AnswerValue | undefined) => {
    setAnswers((prev) => {
      const next = { ...prev }
      if (value === undefined) delete next[key]
      else next[key] = value
      return next
    })
    // Clear the problem as soon as the respondent acts on it; re-validation
    // happens when they try to advance. A write-in lives under "<key>.other"
    // but its error is reported on the question, so clear that too.
    setErrors((prev) => {
      const owner = key.includes('.') ? key.slice(0, key.indexOf('.')) : key
      if (!(key in prev) && !(owner in prev)) return prev
      const next = { ...prev }
      delete next[key]
      delete next[owner]
      return next
    })
  }, [])

  const goTo = useCallback(
    (next: number) => {
      onStepChange(next)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [onStepChange],
  )

  const focusFirstError = (found: FieldErrors) => {
    const [firstKey] = Object.keys(found)
    if (!firstKey) return
    requestAnimationFrame(() => {
      document.getElementById(`q-${firstKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  const handleNext = () => {
    const found = validateSection(section, answers)
    setErrors(found)
    if (Object.keys(found).length) {
      // Question keys only — which questions people stall on is the useful
      // signal, and what they typed is none of our business.
      track({
        name: 'step_validation_failed',
        edition: schema.edition,
        section: section.key,
        index,
        questions: Object.keys(found),
      })
      focusFirstError(found)
      return
    }

    track({
      name: 'step_completed',
      edition: schema.edition,
      section: section.key,
      index,
    })

    if (!isLast) {
      goTo(index + 1)
      return
    }

    submit.mutate(
      { edition: schema.edition, answers: pruneHidden(schema, answers) },
      {
        onSuccess: (result) => {
          track({
            name: 'survey_submitted',
            edition: schema.edition,
            duration_ms: Date.now() - startedAt.current,
            answers: result.answers,
          })
        },
        onError: (error) => {
          track({
            name: 'survey_submit_failed',
            edition: schema.edition,
            status: error.status,
            questions: Object.keys(error.fieldErrors),
          })

          // The server validates the whole submission, so a problem may belong
          // to an earlier step — jump back to wherever it actually is.
          if (!Object.keys(error.fieldErrors).length) return
          setErrors(error.fieldErrors)
          const [firstKey] = Object.keys(error.fieldErrors)
          const owner = sections.findIndex((s) => s.questions.some((q) => q.key === firstKey))
          if (owner >= 0 && owner !== index) goTo(owner)
          focusFirstError(error.fieldErrors)
        },
      },
    )
  }

  if (submit.isSuccess) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-2xl">{schema.closing.title}</CardTitle>
        </CardHeader>
        <CardContent>
          <Prose className="text-base">{schema.closing.body}</Prose>
        </CardContent>
      </Card>
    )
  }

  const progress = ((index + (isLast ? 1 : 0)) / sections.length) * 100

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <div className="flex items-baseline justify-between text-sm text-muted-foreground">
          <span>
            Step {index + 1} of {sections.length}
          </span>
          <span>{section.title}</span>
        </div>
        <Progress value={progress} />
      </div>

      <Card>
        <CardHeader className="gap-3">
          <CardTitle className="font-heading text-2xl">{section.title}</CardTitle>
          {section.image && !imageFailed && (
            <img
              src={section.image}
              alt=""
              className="w-full rounded-md border object-cover"
              loading="lazy"
              // A missing banner should not leave a broken-image box in the
              // middle of the consent copy.
              onError={() => setImageFailed(true)}
            />
          )}
          <Prose>{section.description}</Prose>
          {section.note && (
            <Alert>
              <AlertDescription>{section.note}</AlertDescription>
            </Alert>
          )}
        </CardHeader>

        <CardContent className="grid gap-8">
          {questions.map((question) => (
            <QuestionRenderer
              key={question.key}
              question={question}
              value={answers[question.key]}
              error={errors[question.key]}
              onChange={(value) => setAnswer(question.key, value)}
              otherText={answers[otherAnswerKey(question.key)] as string | undefined}
              onOtherChange={(text) => setAnswer(otherAnswerKey(question.key), text)}
            />
          ))}
        </CardContent>
      </Card>

      {submit.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {Object.keys(submit.error.fieldErrors).length
              ? 'Some answers need attention before this can be submitted.'
              : submit.error.message}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => goTo(index - 1)}
          disabled={index === 0 || submit.isPending}
        >
          Back
        </Button>
        <Button type="button" onClick={handleNext} disabled={submit.isPending}>
          {submit.isPending ? 'Submitting…' : isLast ? 'Submit' : 'Next'}
        </Button>
      </div>
    </div>
  )
}
