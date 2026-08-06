import type { Meta, StoryObj } from '@storybook/tanstack-react'
import { Award } from 'lucide-react'

import { BadgeDialog } from './badge-dialog'
import { Button } from '@/components/ui/button'
import { BADGE } from '@/content/site'

/**
 * The claim link is passed explicitly: nothing configures `VITE_BADGE_CLAIM_URL`
 * here, so left to itself every story would render the download-only state.
 */
const meta = {
  title: 'Badge',
} satisfies Meta

export default meta

const CLAIM_URL = 'https://davi.ph/r/state-of-davao-web-2026'

// Written out per story rather than shared: `DialogTrigger asChild` passes its
// handler down through the child, and a wrapper component that does not spread
// props swallows it, leaving a trigger that does nothing.
/** Both destinations, as the closing screen offers them once Davi is wired up. */
export const WithDavi: StoryObj = {
  render: () => (
    <BadgeDialog claimUrl={CLAIM_URL}>
      <Button type="button" variant="outline" className="h-11 px-5 text-base">
        <Award aria-hidden="true" />
        {BADGE.trigger}
      </Button>
    </BadgeDialog>
  ),
}

/** No reward configured, which is what ships until the template exists. */
export const DownloadOnly: StoryObj = {
  render: () => (
    <BadgeDialog claimUrl="">
      <Button type="button" variant="outline" className="h-11 px-5 text-base">
        <Award aria-hidden="true" />
        {BADGE.trigger}
      </Button>
    </BadgeDialog>
  ),
}
