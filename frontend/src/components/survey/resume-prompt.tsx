import { History } from 'lucide-react'

import { Button } from '@/components/ui/button'

/**
 * Offered on return when a part-finished response is sitting in the browser.
 *
 * Restoring silently would be smoother, but it also means someone who came
 * back to start fresh — or who is handing a laptop to a colleague — begins
 * halfway through a form pre-filled with answers that are not theirs. Asking
 * costs one click and removes the possibility.
 */
export function ResumePrompt({
  answers,
  step,
  totalSteps,
  savedAt,
  onResume,
  onStartOver,
}: {
  answers: number
  step: number
  totalSteps: number
  savedAt: number
  onResume: () => void
  onStartOver: () => void
}) {
  return (
    <div className="mx-auto grid max-w-md gap-5 py-10">
      <div className="grid justify-items-center gap-3 text-center">
        <History aria-hidden="true" className="size-8 text-muted-foreground" />
        <h1 className="font-heading text-xl font-semibold">Pick up where you left off?</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          This browser has {answers === 1 ? 'an answer' : `${answers} answers`} saved from{' '}
          {relativeTime(savedAt)}, on step {Math.min(step + 1, totalSteps)} of {totalSteps}. Nothing
          has been submitted yet — the draft is only on this device.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" className="h-11" onClick={onResume}>
          Continue
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={onStartOver}>
          Start over
        </Button>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        Starting over deletes the saved answers.
      </p>
    </div>
  )
}

/** Coarse on purpose — the useful signal is "recent" versus "a while ago". */
function relativeTime(savedAt: number): string {
  const minutes = Math.round((Date.now() - savedAt) / 60_000)
  if (minutes < 2) return 'a moment ago'
  if (minutes < 60) return `${minutes} minutes ago`

  const hours = Math.round(minutes / 60)
  if (hours < 24) return hours === 1 ? 'an hour ago' : `${hours} hours ago`

  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}
