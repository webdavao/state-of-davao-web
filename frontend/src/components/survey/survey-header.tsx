import { Link } from '@tanstack/react-router'

import { Wordmark } from '@/components/brand/wordmark'
import { SurveyProgress } from '@/components/survey/survey-progress'
import { ThemeToggle } from '@/components/theme-toggle'
import { useSurveyChrome } from '@/lib/survey-chrome'

/**
 * The form's own chrome: where you are, and the way back out.
 *
 * Only the survey has this. The landing page's hero owns its top edge, where a
 * site nav would be a link to the page you are already on above a title the h1
 * repeats two lines later.
 *
 * The progress block sits inside the bar rather than in a second band under it
 * — two stacked bars cost most of a phone's viewport before a question
 * appears — but it keeps the content width, so it lines up with the questions
 * instead of stretching past them.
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
