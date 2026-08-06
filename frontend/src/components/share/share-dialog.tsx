import type { ReactElement } from 'react'

import { SharePanel } from '@/components/share/share-panel'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { SHARE, type ShareSurface } from '@/content/site'

/**
 * `SharePanel` behind a trigger, for pages that should offer sharing without
 * spending a block of the page on it.
 *
 * The trigger is whatever is passed as the child, so the caller keeps control
 * of how prominent it is: on the landing page it sits beside Start and must not
 * compete with it.
 */
export function ShareDialog({
  title,
  surface = 'landing',
  url,
  children,
}: {
  title: string
  surface?: ShareSurface
  url?: string
  children: ReactElement
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{SHARE.title}</DialogTitle>
          <DialogDescription>{SHARE.lead[surface]}</DialogDescription>
        </DialogHeader>
        <SharePanel surface={surface} title={title} url={url} />
      </DialogContent>
    </Dialog>
  )
}
