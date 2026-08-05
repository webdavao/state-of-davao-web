/**
 * Light / dark / system, persisted per device.
 *
 * The dark palette has always been in `index.css`; nothing ever switched to it.
 * The class goes on `<html>` because the theme is declared as
 * `@custom-variant dark (&:is(.dark *))` — the variables have to be defined on
 * an ancestor of everything, and `<body>` is not an ancestor of `<html>`'s own
 * `color-scheme`.
 */

export const THEMES = ['light', 'dark', 'system'] as const

export type Theme = (typeof THEMES)[number]

export const THEME_STORAGE_KEY = 'sod:theme'

function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value)
}

/**
 * The stored preference, or `system` when there is none.
 *
 * Storage can throw outright — Safari in private mode, or a browser with
 * cookies and site data blocked. A theme is not worth breaking the survey over,
 * so every access here fails soft.
 */
export function readTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isTheme(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

export function writeTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Preference is lost on reload; the toggle still works for this visit.
  }
}

/** What `system` currently resolves to. */
export function systemTheme(): 'light' | 'dark' {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function resolveTheme(theme: Theme): 'light' | 'dark' {
  return theme === 'system' ? systemTheme() : theme
}

/**
 * Puts the resolved theme on `<html>`.
 *
 * `index.html` runs the same two lines inline before first paint, so this is
 * only re-applying a class that is usually already correct — but it is also
 * what makes the toggle take effect, and what keeps `system` following the OS
 * when it changes mid-session.
 */
export function applyTheme(theme: Theme): 'light' | 'dark' {
  const resolved = resolveTheme(theme)
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  return resolved
}
