import type { AnalyticsProvider } from './events'

// Imported dynamically by initAnalytics(), so nothing here reaches the bundle
// of a build with no Firebase config.

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

/** Analytics needs all three; without them there is nothing to initialise. */
function isConfigured(): boolean {
  return Boolean(config.apiKey && config.appId && config.measurementId)
}

export async function createFirebaseProvider(): Promise<AnalyticsProvider | null> {
  if (!isConfigured()) return null

  const [{ initializeApp, getApps }, analyticsModule] = await Promise.all([
    import('firebase/app'),
    import('firebase/analytics'),
  ])

  // Blocked by an extension, an unsupported browser, or cookies disabled.
  if (!(await analyticsModule.isSupported())) return null

  const app = getApps()[0] ?? initializeApp(config)
  const analytics = analyticsModule.getAnalytics(app)

  // No setUserId and no setUserProperties anywhere in this file, on purpose.
  return {
    track(name, params) {
      analyticsModule.logEvent(analytics, name, params)
    },
  }
}
