import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'

import { Prose } from '@/components/prose'
import { ErrorSummary, type SummarisedError } from '@/components/survey/error-summary'
import { QuestionGroup } from '@/components/survey/question-group'
import { QuestionRenderer } from '@/components/survey/question-renderer'
import { ResumePrompt } from '@/components/survey/resume-prompt'
import { SurveyComplete } from '@/components/survey/survey-complete'
import { SurveyProgress } from '@/components/survey/survey-progress'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useAnalytics, useTrackOnce } from '@/hooks/use-analytics'
import { useSubmitSurvey } from '@/hooks/use-survey'
import { isBlank, pruneHidden, visibleQuestions } from '@/lib/answers'
import { clearDraft, countAnswers, readDraft, writeDraft, type Draft } from '@/lib/draft'
import { groupByLead } from '@/lib/question-groups'
import {
  createSectionResolver,
  emptyAnswers,
  sectionFieldNames,
  sectionIndexOf,
} from '@/lib/survey-resolver'
import { otherAnswerKey } from '@/lib/survey-schema'
import type { AnswerValue, Answers, EditionSchema, Question } from '@/lib/survey-schema'

interface SurveyFormProps {
  schema: EditionSchema
  step: number
  onStepChange: (step: number) => void
}

/** How long to wait after the last keystroke before writing the draft. */
const DRAFT_DEBOUNCE_MS = 600

export function SurveyForm({ schema, step, onStepChange }: SurveyFormProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const submit = useSubmitSurvey()
  const track = useAnalytics()
  // Time-to-complete, measured from when the form first mounted.
  const startedAt = useRef(Date.now())
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Suppresses the focus move on first render: taking focus off the top of the
  // page on arrival would skip the header for everyone, not only on Next.
  const mounted = useRef(false)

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
  const groups = useMemo(() => groupByLead(questions), [questions])
  const answeredHere = questions.filter((question) => !isBlank(answers[question.key])).length

  const { draft, onResume, onStartOver } = useDraft({
    schema,
    answers,
    step: index,
    form,
    onStepChange,
    submitted: submit.isSuccess,
  })

  useTrackOnce(`${schema.edition}:${section.key}`, {
    name: 'step_viewed',
    edition: schema.edition,
    section: section.key,
    index,
  })

  // Moving focus to the step heading is what tells a screen reader the page
  // changed at all — scrolling the window says nothing.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    headingRef.current?.focus({ preventScroll: true })
  }, [index])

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
    // The error summary takes focus itself, so scrolling to the first problem
    // as well would fight it. Only jump when there is nothing to summarise.
    if (!failed.some((name) => questions.some((question) => question.key === name))) {
      focusFirst(failed)
    }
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
          // The draft exists to survive an accident, and there is nothing left
          // to survive once the response is stored.
          clearDraft(schema.edition)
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
    return <SurveyComplete closing={schema.closing} title={schema.title} />
  }

  if (draft) {
    return (
      <ResumePrompt
        answers={countAnswers(draft.answers)}
        step={draft.step}
        totalSteps={sections.length}
        savedAt={draft.savedAt}
        onResume={onResume}
        onStartOver={onStartOver}
      />
    )
  }

  const summary = summarise(questions, form.formState.errors)
  const required = questions.filter((question) => question.required).length

  return (
    <form onSubmit={form.handleSubmit(onValid, onInvalid)} noValidate className="grid gap-6">
      <SurveyProgress
        sections={sections}
        index={index}
        answered={answeredHere}
        total={questions.length}
      />

      <header className="grid gap-3">
        {/* The step is the page as far as anyone reading it is concerned, so
            the section title is the h1 and the lead blocks below are h2s. */}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-heading text-2xl font-semibold tracking-tight focus:outline-none"
        >
          {section.title}
        </h1>

        {section.image && !imageFailed && (
          <img
            src={section.image}
            alt=""
            className="w-full rounded-lg border object-cover"
            loading="lazy"
            // A missing banner should not leave a broken-image box in the
            // middle of the consent copy.
            onError={() => setImageFailed(true)}
          />
        )}

        <Prose className="text-base">{section.description}</Prose>

        {section.note && (
          <Alert>
            <AlertDescription>{section.note}</AlertDescription>
          </Alert>
        )}

        {/* Said once for the step instead of tagging thirty-nine questions
            individually. Skipping is meant to feel allowed, not exceptional. */}
        {questions.length > 1 && required === 0 && (
          <p className="text-sm text-muted-foreground">
            Every question here is optional — skip anything you would rather not answer.
          </p>
        )}
      </header>

      <ErrorSummary errors={summary} />

      {groups.map((group) => (
        <QuestionGroup key={group.key} lead={group.lead}>
          {group.questions.map((question) => (
            <Controller
              key={question.key}
              name={question.key}
              control={form.control}
              render={({ field, fieldState }) => (
                <QuestionRenderer
                  question={question}
                  value={field.value as AnswerValue | undefined}
                  number={questions.indexOf(question) + 1}
                  total={questions.length}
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
        </QuestionGroup>
      ))}

      {submit.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {Object.keys(submit.error.fieldErrors).length
              ? 'Some answers need attention before this can be submitted.'
              : submit.error.message}
          </AlertDescription>
        </Alert>
      )}

      {/* Pinned to the bottom of the viewport: on a phone the alternative is
          scrolling past thirteen questions to reach Next, and back up again
          when you change your mind. Opaque for the same reason the progress
          bar is — a half-visible option sliding under the buttons looks like
          a bug, not like depth. */}
      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-border/60 bg-background px-4 py-3">
        <Button
          type="button"
          variant="outline"
          className="h-11 px-5"
          onClick={() => goTo(index - 1)}
          disabled={index === 0 || submit.isPending}
        >
          Back
        </Button>
        <Button type="submit" className="h-11 px-6" disabled={submit.isPending}>
          {submit.isPending ? 'Submitting…' : isLast ? 'Submit' : 'Next'}
        </Button>
      </div>
    </form>
  )
}

/** Field errors turned into the list the summary renders, in question order. */
function summarise(
  questions: Question[],
  errors: Record<string, { message?: string } | undefined>,
): SummarisedError[] {
  return questions
    .filter((question) => errors[question.key]?.message)
    .map((question) => ({
      key: question.key,
      title: question.title,
      message: errors[question.key]?.message ?? '',
    }))
}

/**
 * Keeps the draft in the browser in step with the form, and offers it back on
 * return.
 *
 * Reading happens once, before anything is typed: the prompt is a decision
 * about the visit, not something that can appear halfway through one.
 */
function useDraft({
  schema,
  answers,
  step,
  form,
  onStepChange,
  submitted,
}: {
  schema: EditionSchema
  answers: Answers
  step: number
  form: ReturnType<typeof useForm<Answers>>
  onStepChange: (step: number) => void
  submitted: boolean
}) {
  const track = useAnalytics()
  const [draft, setDraft] = useState<Draft | null>(() =>
    readDraft(schema.edition, schema.version),
  )
  // Set once the prompt is resolved, so writing cannot begin while a draft is
  // still on screen waiting to be accepted or thrown away.
  const [live, setLive] = useState(() => draft === null)

  useTrackOnce(
    draft ? `${schema.edition}:draft` : '',
    draft
      ? {
          name: 'draft_offered',
          edition: schema.edition,
          answers: countAnswers(draft.answers),
          step: draft.step,
        }
      : null,
  )

  useEffect(() => {
    if (!live || submitted) return

    const timer = window.setTimeout(() => {
      writeDraft(schema.edition, { version: schema.version, step, answers })
    }, DRAFT_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [live, submitted, schema.edition, schema.version, step, answers])

  const onResume = useCallback(() => {
    if (!draft) return
    track({
      name: 'draft_restored',
      edition: schema.edition,
      answers: countAnswers(draft.answers),
      step: draft.step,
    })
    // reset() rather than per-field setValue: it also clears the dirty and
    // error state left over from whatever the defaults were.
    form.reset({ ...form.getValues(), ...draft.answers })
    onStepChange(draft.step)
    setDraft(null)
    setLive(true)
  }, [draft, form, onStepChange, schema.edition, track])

  const onStartOver = useCallback(() => {
    if (draft) {
      track({
        name: 'draft_discarded',
        edition: schema.edition,
        answers: countAnswers(draft.answers),
      })
    }
    clearDraft(schema.edition)
    onStepChange(0)
    setDraft(null)
    setLive(true)
  }, [draft, onStepChange, schema.edition, track])

  return { draft, onResume, onStartOver }
}
