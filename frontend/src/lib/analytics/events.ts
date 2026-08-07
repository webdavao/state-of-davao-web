/**
 * The complete set of analytics events, and the only shape they may take.
 *
 * The survey promises respondents anonymity, so what may be measured is
 * deliberately narrow: how far people get, where they stall, and whether
 * submission worked. Every payload here is survey *structure* — section keys,
 * question keys, counts, durations — never answer content.
 *
 * Adding a field that carries what somebody answered breaks that promise. The
 * union is the guard: there is no free-form params bag to slip one into, and
 * `assertNoAnswerContent` re-checks at runtime in dev.
 */
export type AnalyticsEvent =
  /** The landing page resolved. `status` is the edition status it showed. */
  | { name: 'landing_viewed'; edition: string; status: string }
  /** Start was pressed on the landing page. */
  | { name: 'survey_started'; edition: string; sections: number }
  /** The schema loaded and the form is on screen. */
  | { name: 'survey_loaded'; edition: string; version: string; sections: number }
  /** A saved draft was offered on return. `answers` is a count, never content. */
  | { name: 'draft_offered'; edition: string; answers: number; step: number }
  /** The respondent chose to carry on from a saved draft. */
  | { name: 'draft_restored'; edition: string; answers: number; step: number }
  /** The respondent chose to start over, throwing the draft away. */
  | { name: 'draft_discarded'; edition: string; answers: number }
  /** The schema could not be fetched. */
  | { name: 'survey_load_failed'; edition: string }
  /** The edition is not accepting responses, so no form was shown. */
  | { name: 'survey_unavailable'; edition: string; status: string }
  /** A step came into view. `index` is zero-based. */
  | { name: 'step_viewed'; edition: string; section: string; index: number }
  /** A step passed client validation and the respondent moved on. */
  | { name: 'step_completed'; edition: string; section: string; index: number }
  /** A step failed client validation. `questions` are keys, never answers. */
  | {
      name: 'step_validation_failed'
      edition: string
      section: string
      index: number
      questions: string[]
    }
  /** Submitted and accepted. `duration_ms` is time since the form loaded. */
  | { name: 'survey_submitted'; edition: string; duration_ms: number; answers: number }
  /** Submission rejected or failed. `questions` are keys the server objected to. */
  | { name: 'survey_submit_failed'; edition: string; status: number; questions: string[] }
  /** A share panel came on screen. `surface` is where, never who is sharing. */
  | { name: 'share_opened'; edition: string; surface: string }
  /** A share destination was chosen. `via` is the channel, not the recipient. */
  | { name: 'share_used'; edition: string; surface: string; via: string }
  /** The badge dialog was opened. */
  | { name: 'badge_opened'; edition: string }
  /** A badge action was taken. `via` is which action, never who took it. */
  | { name: 'badge_used'; edition: string; via: string }

export type AnalyticsEventName = AnalyticsEvent['name']

/** What a provider receives: the event name, and everything else as params. */
export type AnalyticsParams = Record<string, string | number | boolean | string[]>

export interface AnalyticsProvider {
  track(name: AnalyticsEventName, params: AnalyticsParams): void
}

export function toParams(event: AnalyticsEvent): AnalyticsParams {
  const { name: _name, ...params } = event
  return params as AnalyticsParams
}
