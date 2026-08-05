import { useCallback, useEffect, useState } from 'react'

import { applyTheme, readTheme, writeTheme, type Theme } from '@/lib/theme'

export function useTheme(): {
  theme: Theme
  resolved: 'light' | 'dark'
  setTheme: (t: Theme) => void
} {
  const [theme, setThemeState] = useState<Theme>(() =>
    typeof window === 'undefined' ? 'system' : readTheme(),
  )
  const [resolved, setResolved] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    setResolved(applyTheme(theme))
    // On `system`, keep following the OS: a machine that flips to dark at
    // sunset should not need a reload mid-survey.
    if (theme !== 'system') return

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setResolved(applyTheme('system'))
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [theme])

  const setTheme = useCallback((next: Theme) => {
    writeTheme(next)
    setThemeState(next)
  }, [])

  return { theme, resolved, setTheme }
}
