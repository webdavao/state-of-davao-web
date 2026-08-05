import { useEffect, useRef } from 'react'

import { track, type AnalyticsEvent } from '@/lib/analytics'

/** Stable reference to `track`, for use in callbacks. */
export function useAnalytics() {
  return track
}

/**
 * Fires `event` once per distinct `key`.
 *
 * Steps are revisited — Back, or a server rejection jumping to an earlier
 * section — and each arrival is a real view, but React re-renders are not. The
 * key is what distinguishes the two.
 */
export function useTrackOnce(key: string, event: AnalyticsEvent | null): void {
  const lastKey = useRef<string | null>(null)

  useEffect(() => {
    if (!event) return
    if (lastKey.current === key) return
    lastKey.current = key
    track(event)
    // `event` is rebuilt every render; `key` is what actually identifies it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}
