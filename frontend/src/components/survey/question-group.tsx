import type { ReactNode } from 'react'

import { Prose } from '@/components/prose'
import type { Lead } from '@/lib/survey-schema'

/**
 * One sub-topic within a step.
 *
 * A thirteen-question section presented as a flat list reads as a wall and is
 * answered like one. Broken at the boundaries the schema already marks with
 * `lead`, the same step reads as three short ones — the sub-heading stops being
 * decoration floating in a list and starts being the thing that tells you where
 * you are inside a long step.
 *
 * Questions are separated by a hairline rather than by whitespace alone, so the
 * eye has a fixed unit to move between instead of judging gaps.
 */
export function QuestionGroup({ lead, children }: { lead?: Lead; children: ReactNode }) {
  return (
    <section
      aria-labelledby={lead?.title ? slug(lead.title) : undefined}
      className="grid gap-6 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6"
    >
      {(lead?.title || lead?.body) && (
        <header className="grid gap-2 border-b pb-4">
          {lead.title && (
            <h2 id={slug(lead.title)} className="font-heading text-base font-semibold">
              {lead.title}
            </h2>
          )}
          {lead.body && <Prose>{lead.body}</Prose>}
        </header>
      )}

      {/* Padding on each child rather than a grid gap: with a gap the divider
          sits at the top edge of the next question and the spacing around it
          is lopsided. */}
      <div className="divide-y divide-border/60 *:py-6 *:first:pt-0 *:last:pb-0">{children}</div>
    </section>
  )
}

function slug(title: string): string {
  return `group-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
}
