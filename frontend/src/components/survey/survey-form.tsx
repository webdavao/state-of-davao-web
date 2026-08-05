import { useMemo, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'

import { Prose } from '@/components/prose'
import { QuestionRenderer } from '@/components/survey/question-renderer'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useAnalytics, useTrackOnce } from '@/hooks/use-analytics'
import { useSubmitSurvey } from '@/hooks/use-survey'
import { pruneHidden, visibleQuestions } from '@/lib/answers'
import {
  createSectionResolver,
  emptyAnswers,
  sectionFieldNames,
  sectionIndexOf,
} from '@/lib/survey-resolver'
import { otherAnswerKey } from '@/lib/survey-schema'
import type { AnswerValue, Answers, EditionSchema } from '@/lib/survey-schema'

interface SurveyFormProps {
  schema: EditionSchema
  step: number
  onStepChange: (step: number) => void
}

export function SurveyForm({ schema, step, onStepChange }: SurveyFormProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const submit = useSubmitSurvey()
  const track = useAnalytics()
  // Time-to-complete, measured from when the form first mounted.
  const startedAt = useRef(Date.now())

  const sections = schema.sections
  const index = Math.min(Math.max(step, 0), sections.length - 1)
  const section = sections[index]
  const isLast = index === sections.length - 1

  // One form for the whole survey — answers from earlier steps have to survive
  // going Back, and the final payload is the union of every step.
  const form = useForm<Answers>({
    defaultValues: useMemo(() => emptyAnswers(schema), [schema]),
    // Derived from the schema rather than hand-written, so a question added to
    // the JSON is validated without touching this file.
    resolver: useMemo(() => createSectionResolver(section), [section]),
    mode: 'onSubmit',
    shouldUnregister: false,
  })

  const answers = form.watch()
  const questions = useMemo(() => visibleQuestions(section, answers), [section, answers])

  useTrackOnce(`${schema.edition}:${section.key}`, {
    name: 'step_viewed',
    edition: schema.edition,
    section: section.key,
    index,
  })

  const goTo = (next: number) => {
    onStepChange(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const focusFirst = (keys: string[]) => {
    const [first] = keys
    if (!first) return
    requestAnimationFrame(() => {
      document.getElementById(`q-${first}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  const onInvalid = () => {
    const failed = sectionFieldNames(section).filter((name) => form.getFieldState(name).invalid)
    track({
      name: 'step_validation_failed',
      edition: schema.edition,
      section: section.key,
      index,
      questions: failed,
    })
    focusFirst(failed)
  }

  const onValid = (values: Answers) => {
    track({ name: 'step_completed', edition: schema.edition, section: section.key, index })

    if (!isLast) {
      goTo(index + 1)
      return
    }

    submit.mutate(
      { edition: schema.edition, answers: pruneHidden(schema, values) },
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

          const keys = Object.keys(error.fieldErrors)
          if (!keys.length) return
          // The server validates the whole submission, so a problem may belong
          // to an earlier step — hand it to react-hook-form and jump there.
          for (const key of keys) {
            form.setError(key as never, { type: 'server', message: error.fieldErrors[key] })
          }
          const owner = sectionIndexOf(schema, keys[0])
          if (owner >= 0 && owner !== index) goTo(owner)
          focusFirst(keys)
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
    <form onSubmit={form.handleSubmit(onValid, onInvalid)} noValidate className="grid gap-6">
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
            <Controller
              key={question.key}
              name={question.key}
              control={form.control}
              render={({ field, fieldState }) => (
                <QuestionRenderer
                  question={question}
                  value={field.value as AnswerValue | undefined}
                  onChange={(value) => {
                    field.onChange(value)
                    // Dropping "Other" must drop its text too, or the server
                    // rejects text that no longer has a choice behind it.
                    if (!question.allowOther) return
                    const keeps = Array.isArray(value)
                      ? value.includes('other')
                      : value === 'other'
                    if (!keeps) form.setValue(otherAnswerKey(question.key), undefined as never)
                  }}
                  otherText={form.watch(otherAnswerKey(question.key)) as string | undefined}
                  onOtherChange={(text) =>
                    form.setValue(otherAnswerKey(question.key), text as never, {
                      shouldValidate: false,
                    })
                  }
                  error={fieldState.error?.message}
                />
              )}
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
        <Button type="submit" disabled={submit.isPending}>
          {submit.isPending ? 'Submitting…' : isLast ? 'Submit' : 'Next'}
        </Button>
      </div>
    </form>
  )
}
