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
  /** The destination's own hex, on the mark alone. A second value where the
      published one goes too dark to read on the dark theme; X inverts instead. */
  tint: string
  medium: string
  href: (url: string, text: string) => string
}

// Only X reads a prefilled message. Facebook and LinkedIn dropped their `quote`
// and `summary` parameters and compose from the page's Open Graph tags, so on
// those two the unfurl in index.html is the whole post.
const TARGETS: ShareTarget[] = [
  {
    id: 'facebook',
    label: 'Facebook',
    Mark: FacebookMark,
    tint: 'text-[#1877F2]',
    medium: 'social',
    href: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  },
  {
    id: 'x',
    label: 'X',
    Mark: XMark,
    tint: 'text-foreground',
    medium: 'social',
    href: (url, text) =>
      `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    Mark: LinkedInMark,
    tint: 'text-[#0A66C2] dark:text-[#70B5F9]',
    medium: 'social',
    href: (url) =>
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
  },
]

function siteUrl(): string {
  return typeof window === 'undefined' ? '' : `${window.location.origin}/`
}

/**
 * The link, tagged with where it was handed over. GA4 reads `utm_*` off the
 * landing URL by itself, so no event carries this and nothing needs wiring up.
 */
function taggedUrl(base: string, surface: ShareSurface, via: string, medium: string): string {
  if (!base) return base
  try {
    const url = new URL(base)
    url.searchParams.set('utm_source', via)
    url.searchParams.set('utm_medium', medium)
    url.searchParams.set('utm_campaign', `sodw-${EDITION}`)
    url.searchParams.set('utm_content', surface)
    return url.toString()
  } catch {
    return base
  }
}

function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

/**
 * Every way to hand the survey to somebody else, in one block.
 *
 * Carries no heading: `ShareDialog` and the closing screen each name it in
 * their own voice. `surface` picks the pre-filled wording and tags the links.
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

  useTrackOnce(`${EDITION}:share:${surface}`, {
    name: 'share_opened',
    edition: EDITION,
    surface,
  })

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    track({ name: 'share_used', edition: EDITION, surface, via: 'copy' })
    try {
      await navigator.clipboard.writeText(taggedUrl(url, surface, 'copy', 'referral'))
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
            void navigator
              .share({ title, text, url: taggedUrl(url, surface, 'native', 'referral') })
              .catch(() => {})
          }}
        >
          <Share2 aria-hidden="true" data-icon="inline-start" />
          {SHARE.action}
        </Button>
      )}

      {/* The clean link is what is shown; the copied string carries the tags. */}
      <div className="flex items-center gap-2 rounded-lg border bg-card py-1.5 pr-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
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
              href={target.href(taggedUrl(url, surface, target.id, target.medium), text)}
              target="_blank"
              rel="noreferrer noopener"
              onClick={() =>
                track({ name: 'share_used', edition: EDITION, surface, via: target.id })
              }
            >
              <target.Mark className={cn('size-4', target.tint)} />
              {target.label}
            </a>
          </Button>
        ))}
      </div>
    </div>
  )
}
