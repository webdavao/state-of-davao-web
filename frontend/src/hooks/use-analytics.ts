import { useEffect, useRef } from 'react'

import { track, type AnalyticsEvent } from '@/lib/analytics'

/** Stable reference to `track`, for use in callbacks. */
export function useAnalytics() {
  return track
}

/**
 * Fires `event` once per distinct `key`. Steps are revisited and each arrival
 * is a real view; React re-renders are not.
 */
export function useTrackOnce(key: string, event: AnalyticsEvent | null): void {
  const lastKey = useRef<string | null>(null)

  useEffect(() => {
    if (!event) return
    if (lastKey.current === key) return
    lastKey.current = key
    track(event)
    // `event` is rebuilt every render; `key` identifies it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}
