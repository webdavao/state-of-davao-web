import { useCallback, useEffect, useState } from 'react'

import { applyTheme, readTheme, writeTheme, type Theme } from '@/lib/theme'

export function useTheme(): {
  theme: Theme
  resolved: 'light' | 'dark'
  setTheme: (t: Theme) => void
} {
  // Start at `system` to match SSR HTML; the head script already applied the
  // `.dark` class before first paint, so reading storage after mount avoids a
  // hydration mismatch with zero flash.
  const [theme, setThemeState] = useState<Theme>('system')
  const [resolved, setResolved] = useState<'light' | 'dark'>('light')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setThemeState(readTheme())
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    setResolved(applyTheme(theme))
    // On `system`, keep following the OS without a reload.
    if (theme !== 'system') return

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setResolved(applyTheme('system'))
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [ready, theme])

  const setTheme = useCallback((next: Theme) => {
    writeTheme(next)
    setThemeState(next)
  }, [])

  return { theme, resolved, setTheme }
}
