import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { DataQuestion } from '@/components/report/data-question'
import { NotifyForm } from '@/components/report/notify-form'
import { ReportPending } from '@/components/report/report-pending'
import { ReportView } from '@/components/report/report-view'
import { SYNTHETIC_DEMO_RELEASE } from '@/lib/results-demo'

const meta: Meta = {
  title: 'Report/Editorial System',
  parameters: {
    layout: 'fullscreen',
  },
}

export default meta

type Story = StoryObj

const frameworksSection = SYNTHETIC_DEMO_RELEASE.report.chapters[2].sections[1]
const salarySection = SYNTHETIC_DEMO_RELEASE.report.chapters[3].sections[1]
const withheldSection = SYNTHETIC_DEMO_RELEASE.report.chapters[3].sections[2]

export const FullSyntheticReport: Story = {
  render: () => (
    <div className="-m-6 mx-auto max-w-none">
      <ReportView payload={SYNTHETIC_DEMO_RELEASE} />
    </div>
  ),
}

export const QuestionPublishedWithSuppressedRows: Story = {
  render: () => (
    <div className="mx-auto max-w-3xl py-6">
      <DataQuestion
        section={frameworksSection}
        edition="2026"
        reportTitle={SYNTHETIC_DEMO_RELEASE.report.title}
        fieldworkLabel={SYNTHETIC_DEMO_RELEASE.report.fieldworkLabel}
        kThreshold={5}
      />
    </div>
  ),
}

export const QuestionCoarsenedBands: Story = {
  render: () => (
    <div className="mx-auto max-w-3xl py-6">
      <DataQuestion
        section={salarySection}
        edition="2026"
        reportTitle={SYNTHETIC_DEMO_RELEASE.report.title}
        fieldworkLabel={SYNTHETIC_DEMO_RELEASE.report.fieldworkLabel}
        kThreshold={5}
      />
    </div>
  ),
}

export const QuestionWithheldSmallCell: Story = {
  render: () => (
    <div className="mx-auto max-w-3xl py-6">
      <DataQuestion
        section={withheldSection}
        edition="2026"
        reportTitle={SYNTHETIC_DEMO_RELEASE.report.title}
        fieldworkLabel={SYNTHETIC_DEMO_RELEASE.report.fieldworkLabel}
        kThreshold={5}
      />
    </div>
  ),
}

export const NotifyFormIdle: Story = {
  render: () => (
    <div className="mx-auto max-w-xl py-8">
      <NotifyForm
        edition="2027"
        onSubmitOverride={async () => {
          await new Promise((resolve) => setTimeout(resolve, 400))
        }}
      />
    </div>
  ),
}

export const NotifyFormSuccess: Story = {
  render: () => (
    <div className="mx-auto max-w-xl py-8">
      <NotifyForm edition="2027" initialState="success" />
    </div>
  ),
}

export const NotifyFormError: Story = {
  render: () => (
    <div className="mx-auto max-w-xl py-8">
      <NotifyForm
        edition="2027"
        initialState="error"
        initialErrorMessage="Enter a valid email address before submitting."
      />
    </div>
  ),
}

export const PendingPrePublication: Story = {
  render: () => (
    <div className="-m-6 mx-auto max-w-none">
      <ReportPending edition="2026" surveyStatus="closed" />
    </div>
  ),
}
