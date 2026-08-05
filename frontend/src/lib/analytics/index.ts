import type { AnalyticsEvent, AnalyticsParams, AnalyticsProvider } from './events'
import { toParams } from './events'

export type { AnalyticsEvent, AnalyticsProvider } from './events'

// Analytics for the survey app.
//
// Off unless a provider is configured, so the app runs — and every test and
// Storybook story runs — with no network calls and nothing to opt out of.

let provider: AnalyticsProvider | null = null
let ready = false
/** Events fired before the provider finished loading. */
const pending: AnalyticsEvent[] = []

/**
 * Params may only carry survey structure: keys, counts, durations.
 *
 * Answer content is prose — it has spaces, punctuation and length. Requiring
 * every string to be a short identifier makes leaking an answer fail loudly in
 * development instead of quietly shipping it to a third party.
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

/**
 * Installs a provider directly, bypassing env configuration.
 *
 * Used by Storybook to show events in the UI and by the browser tests to assert
 * on the event stream. Pass null to disable.
 */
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
    // Fail closed: drop it rather than risk shipping answer content, and make
    // it impossible to miss while developing.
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

/**
 * Loads the configured provider, if there is one.
 *
 * Firebase is imported dynamically so its ~100kB stays out of the main bundle
 * and out of builds that never configure it.
 */
export async function initAnalytics(): Promise<void> {
  if (ready) return

  if (doNotTrack()) {
    ready = true
    pending.length = 0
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
