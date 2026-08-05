import { useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { SurveyHeader } from '@/components/survey/survey-header'
import { resetAnalytics, setAnalyticsProvider } from '@/lib/analytics'
import { SurveyChromeProvider } from '@/lib/survey-chrome'
import { clearDraft, writeDraft } from '@/lib/draft'
import type { EditionSchema } from '@/lib/survey-schema'

import { SurveyForm } from './survey-form'
import { miniSchema } from './__fixtures__/questions'

type SubmitOutcome = 'accepts' | 'rejects' | 'fails'

/** Whether the browser already holds a part-finished response. */
type DraftState = 'none' | 'saved'

/**
 * Answers the submit call so the whole flow runs with no backend.
 *
 * Stubbing fetch keeps this dependency-free; the PocketBase SDK goes through
 * fetch for every request, so intercepting it covers the client without the
 * story knowing anything about the SDK.
 */
function useStubbedSubmit(outcome: SubmitOutcome) {
  useEffect(() => {
    const real = window.fetch
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : String((input as Request).url ?? input)
      if (!url.includes('/api/survey/submit')) return real(input, init)

      if (outcome === 'fails') {
        throw new Error('network down')
      }
      if (outcome === 'rejects') {
        return new Response(
          JSON.stringify({
            status: 400,
            message: 'The submission did not validate.',
            // Deliberately a step-one question: the form should jump back to
            // the section that owns it rather than reporting it where you are.
            data: { consent: { code: 'validation_consent_required', message: 'Consent is required.' } },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ id: 'stub123', edition: '2026', answers: 4 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return () => {
      window.fetch = real
    }
  }, [outcome])
}

interface HarnessProps {
  schema: EditionSchema
  /** How the stubbed backend answers Submit. */
  outcome: SubmitOutcome
  /** Step to open on. */
  initialStep: number
  /** What is sitting in localStorage when the story opens. */
  draft: DraftState
}

/**
 * Storybook shares one origin across stories, so a draft written by one would
 * greet the next with a resume prompt. The useState initialiser runs in the
 * parent's render — the last moment before SurveyForm reads storage.
 */
function useSeededDraft(schema: EditionSchema, state: DraftState) {
  useState(() => {
    if (state === 'saved') {
      writeDraft(schema.edition, {
        version: schema.version,
        step: 1,
        answers: { consent: true, experience_years: '3_5' },
        savedAt: Date.now() - 45 * 60_000,
      })
    } else {
      clearDraft(schema.edition)
    }
    return null
  })
}

interface CapturedEvent {
  name: string
  params: Record<string, unknown>
}

/**
 * Swaps in a provider that records instead of sending, so the funnel is visible
 * while working on the form. Nothing reaches Firebase from Storybook.
 */
function useCapturedAnalytics() {
  const [events, setEvents] = useState<CapturedEvent[]>([])

  useEffect(() => {
    setAnalyticsProvider({
      track: (name, params) => setEvents((prev) => [...prev, { name, params }]),
    })
    return () => resetAnalytics()
  }, [])

  return events
}

function Harness({ schema, outcome, initialStep, draft }: HarnessProps) {
  useSeededDraft(schema, draft)
  useStubbedSubmit(outcome)
  const events = useCapturedAnalytics()
  // The real app keeps this in the URL; a story holds it locally so the
  // Storybook frame is not navigating.
  const [step, setStep] = useState(initialStep)

  // The header is where the progress indicator lives, so a story without it
  // would be missing half of what it is showing.
  return (
    <SurveyChromeProvider>
      <div className="-mx-6 -mt-6 mb-6">
        <SurveyHeader />
      </div>
      <SurveyForm schema={schema} step={step} onStepChange={setStep} />

      <div className="grid gap-1 rounded-md border border-dashed p-3 text-xs">
        <span className="font-medium text-muted-foreground">
          Analytics events ({events.length})
        </span>
        {events.length === 0 ? (
          <span className="text-muted-foreground">none yet</span>
        ) : (
          events.map((event, i) => (
            <code key={i} data-testid="analytics-event">
              {event.name} {JSON.stringify(event.params)}
            </code>
          ))
        )}
      </div>
    </SurveyChromeProvider>
  )
}

const meta = {
  title: 'Survey/SurveyForm',
  component: Harness,
  args: { schema: miniSchema, outcome: 'accepts', initialStep: 0, draft: 'none' },
  argTypes: {
    outcome: {
      control: 'inline-radio',
      options: ['accepts', 'rejects', 'fails'],
      description: 'How the stubbed backend answers Submit',
    },
    initialStep: { control: { type: 'number', min: 0, max: 2 } },
    draft: {
      control: 'inline-radio',
      options: ['none', 'saved'],
      description: 'What is already in localStorage for this edition',
    },
  },
} satisfies Meta<typeof Harness>

export default meta
type Story = StoryObj<typeof meta>

/** Walk it: consent, answer the two questions, submit, land on the closing card. */
export const Default: Story = {}

/** Opens on the last step, so Submit is one click away. */
export const LastStep: Story = { args: { initialStep: 2 } }

/**
 * The server rejects a question from step one.
 *
 * The form maps per-question errors back to the section that owns them and
 * jumps there, rather than showing the problem on whichever step you happened
 * to submit from.
 */
export const ServerRejects: Story = { args: { outcome: 'rejects', initialStep: 2 } }

/** A transport failure, which has no per-question detail to show. */
export const SubmitFails: Story = { args: { outcome: 'fails', initialStep: 2 } }

/** Continue restores and jumps to the saved step; Start over deletes it. */
export const ResumesADraft: Story = { args: { draft: 'saved' } }

/** Press Next without ticking consent to see the summary take focus. */
export const ValidationSummary: Story = { args: { initialStep: 0 } }
