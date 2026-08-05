import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { EditionStatus } from '@/lib/survey-schema'

// The three ways the survey can fail to be a form. Shared by the landing page
// and the form route so the same situation reads the same at either URL.

/** Shaped like the page it stands in for, so nothing reflows on arrival. */
export function SurveyLoading({ label = 'Loading the survey' }: { label?: string }) {
  return (
    <div className="grid gap-8" aria-busy="true" aria-live="polite" aria-label={label}>
      <div className="grid gap-3">
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
      </div>
      <Skeleton className="h-2 w-full rounded-full" />
      <div className="grid gap-6 rounded-xl p-5 ring-1 ring-foreground/10">
        <Skeleton className="h-6 w-2/5" />
        <div className="grid gap-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
        <div className="grid gap-2">
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
      </div>
    </div>
  )
}

export function SurveyLoadError({
  onRetry,
  isRetrying,
}: {
  onRetry?: () => void
  isRetrying?: boolean
}) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-4 py-10 text-center">
      <AlertTriangle aria-hidden="true" className="size-8 text-muted-foreground" />
      <div className="grid gap-2">
        <h1 className="font-heading text-xl font-semibold">The survey could not be loaded</h1>
        <p className="text-sm text-muted-foreground">
          This is usually a connection hiccup rather than anything you did. Trying again is worth a
          shot.
        </p>
      </div>
      {onRetry && (
        <Button type="button" className="h-11 px-5" onClick={onRetry} disabled={isRetrying}>
          {isRetrying ? 'Retrying…' : 'Try again'}
        </Button>
      )}
    </div>
  )
}

export function SurveyUnavailable({ title, status }: { title: string; status: EditionStatus }) {
  const closed = status === 'closed'
  const Icon = closed ? CheckCircle2 : CalendarClock

  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-4 py-10 text-center">
      <Icon aria-hidden="true" className="size-8 text-muted-foreground" />
      <div className="grid gap-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {closed
            ? 'This edition has closed. Thank you to everyone who took part — the anonymised dataset and the write-up are being prepared now.'
            : 'This edition is not open yet. It will be announced in the local developer communities when it is.'}
        </p>
      </div>
    </div>
  )
}
