import { useCallback, useEffect, useState } from 'react'

import { applyTheme, readTheme, writeTheme, type Theme } from '@/lib/theme'

/**
 * The current theme and a setter that persists it.
 *
 * While the choice is `system` this keeps following the OS: someone whose
 * machine flips to dark at sunset should not have to reload the survey.
 */
export function useTheme(): { theme: Theme; resolved: 'light' | 'dark'; setTheme: (t: Theme) => void } {
  const [theme, setThemeState] = useState<Theme>(() =>
    typeof window === 'undefined' ? 'system' : readTheme(),
  )
  const [resolved, setResolved] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    setResolved(applyTheme(theme))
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
