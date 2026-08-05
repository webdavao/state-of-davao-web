import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { validateQuestion } from '@/lib/answers'
import type { AnswerValue, Question } from '@/lib/survey-schema'

import { QuestionRenderer } from './question-renderer'
import * as fixtures from './__fixtures__/questions'

interface HarnessProps {
  question: Question
  /** Starting answer, for showing a filled-in state. */
  initialValue?: AnswerValue
  /** Force the error slot, independent of what the validator says. */
  error?: string
}

/**
 * Renders the question for real and reports back what it produced: the answer
 * exactly as it would be submitted, and the validator's live verdict. That is
 * the bit worth seeing while iterating — a control can look right and still
 * emit the wrong shape.
 */
function Harness({ question, initialValue, error }: HarnessProps) {
  const [value, setValue] = useState<AnswerValue | undefined>(initialValue)
  const problem = validateQuestion(question, value)

  return (
    <div className="grid gap-6">
      <QuestionRenderer question={question} value={value} onChange={setValue} error={error} />

      <div className="grid gap-2 rounded-md border border-dashed p-3 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className="font-medium text-muted-foreground">Answer sent as</span>
          <code data-testid="answer-payload" className="text-right">
            {value === undefined ? '(omitted)' : JSON.stringify(value)}
          </code>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-medium text-muted-foreground">Validation</span>
          <code
            data-testid="validation-verdict"
            className={problem ? 'text-destructive' : 'text-right'}
          >
            {problem ?? 'ok'}
          </code>
        </div>
      </div>
    </div>
  )
}

const meta = {
  title: 'Survey/QuestionRenderer',
  component: Harness,
  argTypes: {
    error: { control: 'text', description: 'Force the error slot' },
    question: { control: 'object' },
  },
} satisfies Meta<typeof Harness>

export default meta
type Story = StoryObj<typeof meta>

// One story per question type: each is the field in the chrome it really ships
// with, which is where you want to be when changing either.

export const SingleChoice: Story = { args: { question: fixtures.singleChoice } }

export const MultiChoice: Story = { args: { question: fixtures.multiChoice } }

/** `maxSelect` disables the remaining boxes rather than failing after the fact. */
export const MultiChoiceCapped: Story = {
  args: { question: fixtures.cappedMultiChoice, initialValue: ['compensation', 'tech_stack'] },
}

/** `role: consent` renders its title beside the box and must be affirmative. */
export const Consent: Story = { args: { question: fixtures.consent } }

export const Scale: Story = { args: { question: fixtures.scale } }

/** Grid on md+, one radio group per row below that — resize the preview. */
export const Matrix: Story = { args: { question: fixtures.matrix } }

export const ShortText: Story = { args: { question: fixtures.shortText } }

export const LongText: Story = { args: { question: fixtures.longText } }

export const Email: Story = { args: { question: fixtures.email } }

/** The error slot, as `SurveyForm` fills it after a failed step. */
export const WithError: Story = {
  args: { question: fixtures.singleChoice, error: 'This question is required.' },
}

/** A long title, to check the required asterisk stays attached when it wraps. */
export const WrappingTitle: Story = {
  args: {
    question: {
      ...fixtures.singleChoice,
      title:
        'How often do you use AI tools (e.g., GitHub Copilot, ChatGPT) in your development workflow?',
      help: undefined,
    },
  },
}

/**
 * A type this build has no renderer for.
 *
 * The schema is fetched at runtime, so a backend can ship a new question type
 * before the frontend does. The question degrades to a message instead of
 * taking the step down with it, and the validator defers to the server so a
 * required one cannot trap the respondent.
 */
export const UnsupportedType: Story = { args: { question: fixtures.unknownType } }
