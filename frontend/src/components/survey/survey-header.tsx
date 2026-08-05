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
 * The progress indicator is fused into the bar rather than stacked under it: a
 * second band reads as a separate object and costs most of a phone's viewport
 * before a question appears. The position sits on the wordmark's row and the
 * segments are the bar's own bottom edge.
 */
export function SurveyHeader() {
  const chrome = useSurveyChrome()

  return (
    <header className="sticky top-0 z-40 bg-banner text-banner-foreground">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-3 px-4">
        <Link
          to="/"
          aria-label="Leave the survey, back to webDavao"
          className="shrink-0 rounded-sm focus-visible:ring-3 focus-visible:ring-banner-foreground/40 focus-visible:outline-none"
        >
          <Wordmark className="h-5" onDark />
        </Link>

        <span aria-hidden="true" className="shrink-0 text-banner-foreground/30">
          /
        </span>

        {/* The tests wait on this string to know a step actually changed. */}
        <span className="min-w-0 truncate text-sm font-medium tabular-nums">
          {chrome ? `Step ${chrome.index + 1} of ${chrome.sections.length}` : 'State of Davao Web'}
        </span>

        <div className="ml-auto flex shrink-0 items-center gap-3">
          {chrome && chrome.total > 0 && (
            <span className="hidden text-sm text-banner-foreground/70 tabular-nums sm:inline">
              {chrome.answered} of {chrome.total} answered
            </span>
          )}
          <ThemeToggle onDark />
        </div>
      </div>

      {chrome && (
        <SurveyProgress
          sections={chrome.sections}
          index={chrome.index}
          answered={chrome.answered}
          total={chrome.total}
        />
      )}
    </header>
  )
}
