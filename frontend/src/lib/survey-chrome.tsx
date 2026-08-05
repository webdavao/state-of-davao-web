import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

/**
 * Where the respondent is, published by the form and consumed by the header.
 *
 * The progress indicator lives in the navbar rather than under it, so the two
 * have to share state across a route boundary. A context is the smallest way to
 * do that; the alternative is threading step state up through the router.
 */
export interface SurveyChrome {
  sections: { key: string; title: string }[]
  index: number
  /** Visible questions answered on the current step. */
  answered: number
  /** Visible questions on the current step. */
  total: number
}

const ChromeContext = createContext<SurveyChrome | null>(null)
const SetChromeContext = createContext<(chrome: SurveyChrome | null) => void>(() => {})

export function SurveyChromeProvider({ children }: { children: ReactNode }) {
  const [chrome, setChrome] = useState<SurveyChrome | null>(null)

  return (
    <SetChromeContext.Provider value={setChrome}>
      <ChromeContext.Provider value={chrome}>{children}</ChromeContext.Provider>
    </SetChromeContext.Provider>
  )
}

/** Null anywhere that is not a step of the form. */
export function useSurveyChrome(): SurveyChrome | null {
  return useContext(ChromeContext)
}

/** Publishes the current step, and clears it on the way out. */
export function usePublishSurveyChrome(chrome: SurveyChrome | null): void {
  const setChrome = useContext(SetChromeContext)
  const { sections, index, answered, total } = chrome ?? {}

  // Depends on the values rather than the object, which is rebuilt every render.
  const value = useMemo(
    () => (sections ? { sections, index: index ?? 0, answered: answered ?? 0, total: total ?? 0 } : null),
    [sections, index, answered, total],
  )

  useEffect(() => {
    setChrome(value)
    return () => setChrome(null)
  }, [setChrome, value])
}
