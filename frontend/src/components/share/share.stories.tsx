import type { Meta, StoryObj } from '@storybook/tanstack-react'
import { Share2 } from 'lucide-react'

import { ShareDialog } from './share-dialog'
import { SharePanel } from './share-panel'
import { Button } from '@/components/ui/button'
import { miniSchema } from '@/components/survey/__fixtures__/questions'

/**
 * Handing the survey to somebody else. The URL is passed explicitly here: left
 * to itself the panel reads `window.location.origin`, which in Storybook is
 * localhost.
 */
const meta = {
  title: 'Share',
} satisfies Meta

export default meta

const URL = 'https://survey.webdavao.org/'

/** As it appears at the end, under the closing copy. */
export const Inline: StoryObj = {
  render: () => (
    <div className="max-w-xl">
      <SharePanel surface="complete" title={miniSchema.title} url={URL} />
    </div>
  ),
}

/** The same panel behind the landing page's trigger, with the invite wording. */
export const InModal: StoryObj = {
  render: () => (
    <ShareDialog title={miniSchema.title} surface="landing" url={URL}>
      <Button type="button" variant="outline" className="h-11 px-5 text-base">
        <Share2 aria-hidden="true" data-icon="inline-start" />
        Pass it on
      </Button>
    </ShareDialog>
  ),
}
