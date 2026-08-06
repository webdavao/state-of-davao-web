import type { ReactElement } from 'react'
import { Download } from 'lucide-react'

import { DaviMark } from '@/components/badge/davi-mark'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { BADGE } from '@/content/site'
import { useAnalytics } from '@/hooks/use-analytics'
import { BADGE_CLAIM_URL, BADGE_FILENAME, BADGE_IMAGE } from '@/lib/badge'
import { EDITION } from '@/lib/edition'

// Davi's own blue, so the action looks like the thing it hands off to. A brand
// that is not this one cannot come from the tokens, the same way the share
// panel carries each destination's hex.
const DAVI_BLUE = 'bg-[#1E58A4] text-white hover:bg-[#154B91]'

/**
 * The badge, behind a trigger. The child is the trigger, so the caller decides
 * how loud it is.
 *
 * What is previewed is the downloadable artwork rather than a Davi-side
 * rendering: both actions lead to the same image, and only one of them can be
 * shown before it is claimed.
 */
export function BadgeDialog({
  children,
  claimUrl = BADGE_CLAIM_URL,
}: {
  children: ReactElement
  /** Defaults to the configured reward. Set it in stories, which have none. */
  claimUrl?: string
}) {
  const track = useAnalytics()

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) track({ name: 'badge_opened', edition: EDITION })
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{BADGE.title}</DialogTitle>
          <DialogDescription>{BADGE.lead}</DialogDescription>
        </DialogHeader>

        <img
          src={BADGE_IMAGE}
          alt={BADGE.alt}
          width={1200}
          height={1200}
          className="w-full rounded-lg border"
        />

        <div className="grid gap-2">
          {claimUrl && (
            <Button asChild className={`h-11 w-full ${DAVI_BLUE}`}>
              <a
                href={claimUrl}
                target="_blank"
                rel="noreferrer noopener"
                onClick={() => track({ name: 'badge_used', edition: EDITION, via: 'davi' })}
              >
                {BADGE.claim}
                {/* Button squares up any child svg that carries no `size-`
                    class, which crushes a 2.8:1 wordmark. */}
                <DaviMark className="h-5! w-auto!" />
              </a>
            </Button>
          )}

          <Button asChild variant="outline" className="h-11 w-full">
            <a
              href={BADGE_IMAGE}
              download={BADGE_FILENAME}
              onClick={() => track({ name: 'badge_used', edition: EDITION, via: 'download' })}
            >
              <Download aria-hidden="true" />
              {BADGE.download}
            </a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
