import { useState, type ReactElement } from 'react'
import { Check, Copy, Share2 } from 'lucide-react'

import { FacebookMark, LinkedInMark, XMark } from '@/components/share/social-marks'
import { Button } from '@/components/ui/button'
import { SHARE, shareText, type ShareSurface } from '@/content/site'
import { useAnalytics, useTrackOnce } from '@/hooks/use-analytics'
import { EDITION } from '@/lib/edition'
import { cn } from '@/lib/utils'

interface ShareTarget {
  id: string
  label: string
  Mark: (props: { className?: string }) => ReactElement
  href: (url: string, text: string) => string
}

/**
 * Only X reads a prefilled message. Facebook and LinkedIn dropped their `quote`
 * and `summary` parameters and compose the card from the page's own Open Graph
 * tags instead, so on those two the unfurl in `index.html` is the entire post.
 */
const TARGETS: ShareTarget[] = [
  {
    id: 'facebook',
    label: 'Facebook',
    Mark: FacebookMark,
    href: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  {
    id: 'x',
    label: 'X',
    Mark: XMark,
    href: (url, text) =>
      `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    Mark: LinkedInMark,
    href: (url) =>
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
  },
]

function siteUrl(): string {
  return typeof window === 'undefined' ? '' : `${window.location.origin}/`
}

/** What a link looks like when a person reads it rather than clicks it. */
function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

/**
 * Every way to hand the survey to somebody else, in one block.
 *
 * Shown inline after a response is stored and inside a modal on the landing
 * page, which is why it carries no heading of its own: `ShareDialog` and the
 * closing screen each name it in their own voice.
 */
export function SharePanel({
  surface,
  title,
  url = siteUrl(),
  className,
}: {
  surface: ShareSurface
  /** The edition title, which the pre-filled text is written around. */
  title: string
  /** Defaults to this origin. Set it in stories, where that is Storybook. */
  url?: string
  className?: string
}) {
  const track = useAnalytics()
  const [copied, setCopied] = useState(false)
  const text = shareText(title, surface)

  // Radix unmounts the modal's content on close, so this also counts a reopen.
  useTrackOnce(`${EDITION}:share:${surface}`, {
    name: 'share_opened',
    edition: EDITION,
    surface,
  })

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    track({ name: 'share_used', edition: EDITION, surface, via: 'copy' })
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard denied. The link is on screen either way, ready to select.
    }
  }

  return (
    <div className={cn('grid gap-3', className)}>
      {canShare && (
        <Button
          type="button"
          className="h-11 w-full sm:w-fit sm:px-6"
          onClick={() => {
            track({ name: 'share_used', edition: EDITION, surface, via: 'native' })
            // Dismissing the share sheet rejects; that is not an error.
            void navigator.share({ title, text, url }).catch(() => {})
          }}
        >
          <Share2 aria-hidden="true" data-icon="inline-start" />
          Share it
        </Button>
      )}

      <div className="flex items-center gap-2 rounded-lg border bg-card py-1.5 pr-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground" title={url}>
          {displayUrl(url)}
        </span>
        <Button
          type="button"
          variant="outline"
          className="h-9 shrink-0"
          aria-label={copied ? 'Link copied' : SHARE.copyLabel}
          onClick={() => void copy()}
        >
          {copied ? (
            <Check aria-hidden="true" data-icon="inline-start" />
          ) : (
            <Copy aria-hidden="true" data-icon="inline-start" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{SHARE.targetsLead}</span>
        {TARGETS.map((target) => (
          <Button key={target.id} asChild variant="outline" className="h-9">
            <a
              href={target.href(url, text)}
              target="_blank"
              rel="noreferrer noopener"
              onClick={() =>
                track({ name: 'share_used', edition: EDITION, surface, via: target.id })
              }
            >
              <target.Mark className="size-4" />
              {target.label}
            </a>
          </Button>
        ))}
      </div>
    </div>
  )
}
