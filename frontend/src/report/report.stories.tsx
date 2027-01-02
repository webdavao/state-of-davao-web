import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { SYNTHETIC_DEMO_RELEASE } from '@/lib/results-demo'
import { SYNTHETIC_DEMO_SMALL_RELEASE } from '@/lib/results-demo-small'
import { DataQuestion } from '@/report/data-question'
import { NotifyForm } from '@/report/notify-form'
import { ReportPending } from '@/report/report-pending'
import { ReportView } from '@/report/report-view'
import { WithheldLedger } from '@/report/withheld-ledger'
import '@/report/report.css'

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

const smallPipSection = SYNTHETIC_DEMO_SMALL_RELEASE.report.chapters[1].sections[0]
const smallWithheldEntries = SYNTHETIC_DEMO_SMALL_RELEASE.report.chapters.flatMap((chapter) =>
  chapter.sections
    .filter((section) => section.status === 'withheld')
    .map((section) => ({ chapterTitle: chapter.title, section })),
)

function FullBleedStoryFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="-my-6 w-screen max-w-none"
      style={{ marginLeft: 'calc(50% - 50vw)', marginRight: 'calc(50% - 50vw)' }}
    >
      {children}
    </div>
  )
}

export const SmallCohortMagazineReport: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <ReportView payload={SYNTHETIC_DEMO_SMALL_RELEASE} />
    </FullBleedStoryFrame>
  ),
}

export const FullSyntheticReport: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <ReportView payload={SYNTHETIC_DEMO_RELEASE} />
    </FullBleedStoryFrame>
  ),
}

export const PipStripQuestion: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-6xl">
          <DataQuestion
            section={smallPipSection}
            edition="2026"
            reportTitle={SYNTHETIC_DEMO_SMALL_RELEASE.report.title}
            fieldworkLabel={SYNTHETIC_DEMO_SMALL_RELEASE.report.fieldworkLabel}
            kThreshold={5}
          />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const WithheldLedgerPreview: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-6xl">
          <WithheldLedger entries={smallWithheldEntries} />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const QuestionPublishedWithSuppressedRows: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-6xl">
          <DataQuestion
            section={frameworksSection}
            edition="2026"
            reportTitle={SYNTHETIC_DEMO_RELEASE.report.title}
            fieldworkLabel={SYNTHETIC_DEMO_RELEASE.report.fieldworkLabel}
            kThreshold={5}
          />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const QuestionCoarsenedBands: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-6xl">
          <DataQuestion
            section={salarySection}
            edition="2026"
            reportTitle={SYNTHETIC_DEMO_RELEASE.report.title}
            fieldworkLabel={SYNTHETIC_DEMO_RELEASE.report.fieldworkLabel}
            kThreshold={5}
          />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const QuestionWithheldSmallCell: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-6xl">
          <DataQuestion
            section={withheldSection}
            edition="2026"
            reportTitle={SYNTHETIC_DEMO_RELEASE.report.title}
            fieldworkLabel={SYNTHETIC_DEMO_RELEASE.report.fieldworkLabel}
            kThreshold={5}
          />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const NotifyFormIdle: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-xl">
          <NotifyForm
            edition="2027"
            onSubmitOverride={async () => {
              await new Promise((resolve) => setTimeout(resolve, 400))
            }}
          />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const NotifyFormSuccess: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-xl">
          <NotifyForm edition="2027" initialState="success" />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const NotifyFormError: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <div data-report-edition="2026" className="min-h-screen bg-background px-6 py-10 text-foreground">
        <div className="mx-auto max-w-xl">
          <NotifyForm
            edition="2027"
            initialState="error"
            initialErrorMessage="Enter a valid email address before submitting."
          />
        </div>
      </div>
    </FullBleedStoryFrame>
  ),
}

export const PendingPrePublication: Story = {
  render: () => (
    <FullBleedStoryFrame>
      <ReportPending edition="2026" surveyStatus="closed" />
    </FullBleedStoryFrame>
  ),
}
