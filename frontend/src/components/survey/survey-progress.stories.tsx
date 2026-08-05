import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { SurveyProgress } from './survey-progress'
import { miniSchema } from './__fixtures__/questions'

const sections = [
  { key: 'consent', title: 'Your Privacy is Our Priority' },
  { key: 'about_you', title: 'About You (The "Who")' },
  { key: 'tech_stack', title: 'Your Technology Stack (The "What")' },
  { key: 'work_career', title: 'Your Work & Career (The "How")' },
  { key: 'community', title: 'Our Davao Community (The "Where")' },
  { key: 'conclusion', title: 'Conclusion & Follow-up' },
]

const meta = {
  title: 'Survey/SurveyProgress',
  component: SurveyProgress,
  // It is the bottom edge of the green navbar, so it is meaningless off it.
  decorators: [
    (Story) => (
      <div className="bg-banner p-0 pt-10">
        <Story />
      </div>
    ),
  ],
  args: { sections, index: 0, answered: 0, total: 1 },
  argTypes: {
    index: { control: { type: 'number', min: 0, max: 5 } },
    answered: { control: { type: 'number', min: 0, max: 13 } },
    total: { control: { type: 'number', min: 0, max: 13 } },
  },
} satisfies Meta<typeof SurveyProgress>

export default meta
type Story = StoryObj<typeof meta>

export const Start: Story = {}

/** One checkbox fills the whole first segment. */
export const ConsentGiven: Story = { args: { answered: 1, total: 1 } }

/** The thirteen-question step, half done — the case the old bar could not show. */
export const MidLongStep: Story = { args: { index: 2, answered: 6, total: 13 } }

export const NearlyDone: Story = { args: { index: 5, answered: 2, total: 3 } }

/** Few sections, to check the segments stretch rather than pack left. */
export const FewSections: Story = {
  args: {
    sections: miniSchema.sections.map((section) => ({ key: section.key, title: section.title })),
    index: 1,
    answered: 1,
    total: 2,
  },
}
