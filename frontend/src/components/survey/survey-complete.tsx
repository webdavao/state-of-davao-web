import { DurianMark } from '@/components/brand/wordmark'
import { Prose } from '@/components/prose'
import { SharePanel } from '@/components/share/share-panel'
import { CLOSING } from '@/content/site'
import type { Closing } from '@/lib/survey-schema'

/**
 * The screen after a response is accepted, share prompt included: who answers
 * is the ceiling on what the report can claim, and this is the one moment
 * somebody has already proved they care.
 */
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

      <div className="grid gap-2 rounded-xl border bg-card p-5">
        <h2 className="font-heading text-sm font-semibold">What happens next</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{CLOSING.next}</p>
      </div>

      {/* Inline rather than behind a button: there is nothing else left to do
          on this screen, so a modal would only add a click to the ask. */}
      <div className="grid gap-4 border-t pt-6">
        <p className="text-sm leading-relaxed text-muted-foreground">{CLOSING.shareLead}</p>
        <SharePanel surface="complete" title={title} />
      </div>
    </div>
  )
}
