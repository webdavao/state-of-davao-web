import { Link } from '@tanstack/react-router'

import { Wordmark } from '@/components/brand/wordmark'
import { SurveyProgress } from '@/components/survey/survey-progress'
import { ThemeToggle } from '@/components/theme-toggle'
import { useSurveyChrome } from '@/lib/survey-chrome'

/**
 * The form's own chrome. The progress block sits inside the bar rather than in
 * a second band under it, but keeps the content width so it lines up with the
 * questions.
 */
export function SurveyHeader() {
  const chrome = useSurveyChrome()

  return (
    <header className="sticky top-0 z-40 bg-banner text-banner-foreground">
      <div className="mx-auto w-full max-w-3xl px-4">
        <div className="flex h-14 items-center justify-between gap-4">
          <Link
            to="/"
            aria-label="Leave the survey, back to the start"
            className="shrink-0 rounded-sm focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
          >
            <Wordmark className="h-8" tone="deep" />
          </Link>
          <ThemeToggle onDark />
        </div>

        {chrome && (
          <div className="pb-3">
            <SurveyProgress
              sections={chrome.sections}
              index={chrome.index}
              answered={chrome.answered}
              total={chrome.total}
            />
          </div>
        )}
      </div>
    </header>
  )
}
