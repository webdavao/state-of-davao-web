import { useState } from 'react'
import { Check, Copy, PartyPopper, Share2 } from 'lucide-react'

import { Prose } from '@/components/prose'
import { Button } from '@/components/ui/button'
import { CLOSING, shareText } from '@/content/site'
import type { Closing } from '@/lib/survey-schema'

/**
 * The screen after a response is accepted.
 *
 * It used to be a card with a thank-you in it. That is a waste of the one
 * moment in the whole flow when somebody has just proved they care about this
 * — and since who answers is the ceiling on what the report can claim, an ask
 * to pass it on is worth more here than anywhere else on the site.
 */
export function SurveyComplete({ closing, title }: { closing: Closing; title: string }) {
  return (
    <div className="mx-auto grid max-w-xl gap-8 py-8">
      <div className="grid justify-items-center gap-4 text-center">
        <PartyPopper aria-hidden="true" className="size-9 text-muted-foreground" />
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance">
          {closing.title}
        </h1>
      </div>

      <Prose className="text-base leading-relaxed">{closing.body}</Prose>

      <div className="grid gap-2 rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="font-heading text-sm font-semibold">What happens next</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{CLOSING.next}</p>
      </div>

      <div className="grid gap-3 border-t pt-6">
        <p className="text-sm leading-relaxed text-muted-foreground">{CLOSING.shareLead}</p>
        <ShareActions title={title} />
      </div>
    </div>
  )
}

function ShareActions({ title }: { title: string }) {
  const [copied, setCopied] = useState(false)
  const url = typeof window === 'undefined' ? '' : window.location.origin
  // Feature-detected rather than assumed: the native sheet is the better
  // affordance on a phone and does not exist on most desktops.
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard denied. The URL is in the address bar either way.
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canShare && (
        <Button
          type="button"
          className="h-10"
          onClick={() => {
            void navigator.share({ title, text: shareText(title), url }).catch(() => {
              // Dismissing the share sheet rejects. That is not an error.
            })
          }}
        >
          <Share2 aria-hidden="true" data-icon="inline-start" />
          Share it
        </Button>
      )}
      <Button type="button" variant="outline" className="h-10" onClick={() => void copy()}>
        {copied ? (
          <Check aria-hidden="true" data-icon="inline-start" />
        ) : (
          <Copy aria-hidden="true" data-icon="inline-start" />
        )}
        {copied ? 'Link copied' : 'Copy link'}
      </Button>
    </div>
  )
}
