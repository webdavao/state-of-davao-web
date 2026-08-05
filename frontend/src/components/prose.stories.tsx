import type { Meta, StoryObj } from '@storybook/tanstack-react'

import { Prose } from './prose'

const meta = {
  title: 'Survey/Prose',
  component: Prose,
  argTypes: { children: { control: 'text' } },
} satisfies Meta<typeof Prose>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Every element the schema's markdown fields are allowed to produce.
 *
 * Prose deliberately styles a small, fixed set rather than pulling in a
 * typography plugin, so anything added to the schema copy should be checked
 * here first — an unstyled element is easy to miss inside a long form.
 */
export const AllElements: Story = {
  args: {
    children: [
      'We take your privacy seriously. Please read the following carefully:',
      '',
      '- **This survey is 100% anonymous.** We do not collect personal identifiers.',
      '- All data will be aggregated for the final report.',
      '',
      '### Survey Details',
      '',
      '**Time to Complete:** Approximately 10-15 minutes.',
      '',
      '1. First ordered item',
      '2. Second ordered item',
      '',
      'Follow [PWA Pilipinas Davao](https://www.facebook.com/pwapilipinasdavao) for updates.',
    ].join('\n'),
  },
}

/** The section-description case: a couple of plain paragraphs. */
export const Paragraphs: Story = {
  args: {
    children:
      'This section explores the professional environment for web developers in Davao.\n\nYour anonymous responses help us map career paths and understand compensation.',
  },
}

/** Renders nothing rather than an empty box, so absent schema fields collapse. */
export const Empty: Story = { args: { children: undefined } }
