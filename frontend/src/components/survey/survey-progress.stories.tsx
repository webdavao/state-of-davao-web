import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { SurveyProgress } from './survey-progress'
import { miniSchema } from './__fixtures__/questions'

/**
 * The bar is the only honest answer the respondent gets to "how much is left",
 * so the stories worth having are the ones that used to lie: a one-question
 * step, and a long step part-way through.
 */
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
  args: { sections, index: 0, answered: 0, total: 1 },
  argTypes: {
    index: { control: { type: 'number', min: 0, max: 5 } },
    answered: { control: { type: 'number', min: 0, max: 13 } },
    total: { control: { type: 'number', min: 0, max: 13 } },
  },
} satisfies Meta<typeof SurveyProgress>

export default meta
type Story = StoryObj<typeof meta>

/** Step one, nothing ticked. */
export const Start: Story = {}

/** One checkbox fills the whole first segment — short sections early, moving fast. */
export const ConsentGiven: Story = { args: { answered: 1, total: 1 } }

/**
 * The thirteen-question step, half done.
 *
 * This is the case the old bar could not express at all: it read exactly the
 * same at question one and question twelve.
 */
export const MidLongStep: Story = { args: { index: 2, answered: 6, total: 13 } }

/** The last step, nearly finished. */
export const NearlyDone: Story = { args: { index: 5, answered: 2, total: 3 } }

/** Only two sections, to check the segments stretch rather than pack left. */
export const FewSections: Story = {
  args: {
    sections: miniSchema.sections.map((section) => ({ key: section.key, title: section.title })),
    index: 1,
    answered: 1,
    total: 2,
  },
}
