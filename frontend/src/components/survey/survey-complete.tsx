import { ArrowUpRight, Award, FastForward } from 'lucide-react'

import { BadgeDialog } from '@/components/badge/badge-dialog'
import { DurianMark } from '@/components/brand/wordmark'
import { Prose } from '@/components/prose'
import { SharePanel } from '@/components/share/share-panel'
import { Button } from '@/components/ui/button'
import { BADGE, CLOSING, CREDIT } from '@/content/site'
import type { Closing } from '@/lib/survey-schema'

export function SurveyComplete({ closing, title }: { closing: Closing; title: string }) {
  return (
    <div className="mx-auto grid max-w-xl gap-8 py-8">
      <div className="grid justify-items-center gap-4 text-center">
        <DurianMark className="h-16" />
        <h1 className="font-heading text-2xl font-medium tracking-tight text-balance">
          {closing.title}
        </h1>
      </div>

      <Prose className="text-base leading-relaxed">{closing.body}</Prose>

      <div className="grid grid-cols-[auto_1fr] gap-4 rounded-xl border bg-card p-5">
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-full bg-secondary text-primary"
        >
          <FastForward className="size-4.5" />
        </span>
        <div className="grid gap-2">
          <h2 className="font-heading text-sm font-semibold">What happens next</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{CLOSING.next}</p>
          <a
            href={CREDIT.url}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-1 inline-flex w-fit items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {CLOSING.follow}
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
        </div>
      </div>

      {/* Behind a button: the artwork preview is too big to sit inline above
          the share ask. */}
      <div className="grid justify-items-center">
        <BadgeDialog>
          <Button type="button" variant="outline" className="h-11 px-5 text-base">
            <Award aria-hidden="true" />
            {BADGE.trigger}
          </Button>
        </BadgeDialog>
      </div>

      {/* Inline: nothing else is left to do here, so a modal would only add a
          click. */}
      <div className="grid gap-4 border-t pt-6">
        <p className="text-sm leading-relaxed text-muted-foreground">{CLOSING.shareLead}</p>
        <SharePanel surface="complete" title={title} />
      </div>
    </div>
  )
}
