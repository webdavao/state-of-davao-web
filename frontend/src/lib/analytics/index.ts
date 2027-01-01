import type { AnalyticsEvent, AnalyticsParams, AnalyticsProvider } from './events'
import { toParams } from './events'

export type { AnalyticsEvent, AnalyticsProvider } from './events'

// Off unless a provider is configured, so tests and stories make no network
// calls.

let provider: AnalyticsProvider | null = null
let ready = false
/** Events fired before the provider finished loading. */
const pending: AnalyticsEvent[] = []

/**
 * Answer content is prose: it has spaces, punctuation and length. Requiring
 * every string param to be a short identifier makes a leak fail loudly in dev.
 */
const IDENTIFIER = /^[A-Za-z0-9_.:-]{1,64}$/

function offendingParam(params: AnalyticsParams): string | null {
  for (const [key, value] of Object.entries(params)) {
    const values = Array.isArray(value) ? value : [value]
    for (const item of values) {
      if (typeof item !== 'string') continue
      if (!IDENTIFIER.test(item)) return `${key}=${JSON.stringify(item).slice(0, 40)}`
    }
  }
  return null
}

/** Honoured because the survey's whole premise is not tracking people. */
function doNotTrack(): boolean {
  if (typeof navigator === 'undefined') return false
  const dnt =
    navigator.doNotTrack ??
    (window as { doNotTrack?: string }).doNotTrack ??
    (navigator as { msDoNotTrack?: string }).msDoNotTrack
  return dnt === '1' || dnt === 'yes'
}

/** Bypasses env configuration, for Storybook and the browser tests. */
export function setAnalyticsProvider(next: AnalyticsProvider | null): void {
  provider = next
  ready = true
  if (next) flush()
  else pending.length = 0
}

export function isAnalyticsEnabled(): boolean {
  return provider !== null
}

function flush(): void {
  const queued = pending.splice(0, pending.length)
  for (const event of queued) send(event)
}

function send(event: AnalyticsEvent): void {
  if (!provider) return
  const params = toParams(event)

  const offender = offendingParam(params)
  if (offender) {
    if (import.meta.env.DEV) {
      throw new Error(
        `Analytics event "${event.name}" carries non-identifier data (${offender}). ` +
          'Event params may only contain survey structure, never answer content.',
      )
    }
    return
  }

  try {
    provider.track(event.name, params)
  } catch {
    // Analytics must never take the survey down with it.
  }
}

export function track(event: AnalyticsEvent): void {
  if (!ready) {
    // Bounded so a misconfigured build cannot grow this forever.
    if (pending.length < 50) pending.push(event)
    return
  }
  send(event)
}

/** Firebase is imported dynamically to keep it out of unconfigured builds. */
export async function initAnalytics(): Promise<void> {
  if (ready) return

  if (doNotTrack()) {
    ready = true
    pending.length = 0
    return
  }

  // Test seam for browser suites running against the production PBSSR bundle,
  // where `/src/lib/analytics/index.ts` cannot be dynamically imported.
  const injected =
    typeof window !== 'undefined'
      ? (window as { __SOD_ANALYTICS_PROVIDER__?: AnalyticsProvider }).__SOD_ANALYTICS_PROVIDER__
      : undefined
  if (injected) {
    setAnalyticsProvider(injected)
    return
  }

  try {
    const { createFirebaseProvider } = await import('./firebase-provider')
    provider = await createFirebaseProvider()
  } catch {
    provider = null
  }

  ready = true
  if (provider) flush()
  else pending.length = 0
}

/** Test seam: forget any provider and queued events. */
export function resetAnalytics(): void {
  provider = null
  ready = false
  pending.length = 0
}
