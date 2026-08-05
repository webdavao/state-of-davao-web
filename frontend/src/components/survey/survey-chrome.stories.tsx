import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { ErrorSummary } from './error-summary'
import { ResumePrompt } from './resume-prompt'
import { SurveyComplete } from './survey-complete'
import { SurveyLoadError, SurveyLoading, SurveyUnavailable } from './survey-states'
import { miniSchema } from './__fixtures__/questions'

/** The screens either side of the form. */
const meta = {
  title: 'Survey/Chrome',
} satisfies Meta

export default meta

export const Loading: StoryObj = { render: () => <SurveyLoading /> }

export const LoadFailed: StoryObj = {
  render: () => <SurveyLoadError onRetry={() => {}} />,
}

export const NotOpenYet: StoryObj = {
  render: () => <SurveyUnavailable title={miniSchema.title} status="draft" />,
}

export const Closed: StoryObj = {
  render: () => <SurveyUnavailable title={miniSchema.title} status="closed" />,
}

/** Offered on return. Both buttons are no-ops here. */
export const Resume: StoryObj = {
  render: () => (
    <ResumePrompt
      answers={7}
      step={2}
      totalSteps={6}
      savedAt={Date.now() - 3 * 60 * 60_000}
      onResume={() => {}}
      onStartOver={() => {}}
    />
  ),
}

/** Singular wording, so one problem does not read as generated. */
export const OneError: StoryObj = {
  render: () => (
    <ErrorSummary
      errors={[
        {
          key: 'consent',
          title: 'I have read and understood the above',
          message: 'You must consent before continuing.',
        },
      ]}
    />
  ),
}

export const SeveralErrors: StoryObj = {
  render: () => (
    <ErrorSummary
      errors={[
        {
          key: 'job_priorities',
          title: 'When considering a new job opportunity, what matters most to you?',
          message: 'Please choose exactly 3.',
        },
        {
          key: 'report_email',
          title: 'Where should we send the report?',
          message: 'Please enter a valid email address.',
        },
      ]}
    />
  ),
}

export const Complete: StoryObj = {
  render: () => <SurveyComplete closing={miniSchema.closing} title={miniSchema.title} />,
}
