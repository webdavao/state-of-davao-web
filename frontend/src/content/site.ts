/**
 * Copy that is not a question.
 *
 * The schema owns the instrument; it deliberately says nothing about who is
 * running the survey, how long it takes or what happens to the answers. That
 * copy lives here so `backend/schema/<edition>.json` stays a pure question
 * definition and this file stays editable without a backend deploy.
 *
 * Everything below is prose to be tuned, not derived data — counts, section
 * names and status all come from the schema at runtime.
 */

/**
 * Stated length, shown before anyone starts.
 *
 * Keep it honest and keep it low. A stated length is one of the few things
 * measurably moving whether people begin at all (Crawford, Couper & Lamias
 * 2001, where "8-10 minutes" out-started "20 minutes"), and overstating it
 * costs starts while understating it costs completions. Re-time this against
 * the real instrument whenever the question count moves.
 *
 * It must agree with what the consent section says — a respondent who reads
 * "10 minutes" here and "10-15 minutes" on the next screen has been given a
 * reason to distrust both. The schema's wording is frozen once an edition
 * opens, so this is the side that moves.
 */
export const ESTIMATED_TIME = '10–15 minutes'

/** Where the anonymised results will be published. Shown on the closing screen. */
export const REPORT_PROMISE =
  'Every answer becomes part of a public, anonymised dataset and a written report, both free for anyone to read, quote and re-analyse.'

/** The one-line description under the title. */
export const TAGLINE = 'An open, anonymous look at how we build for the web in Davao.'

export const LANDING = {
  /** Two or three sentences on what this is and who it is for. */
  intro:
    'This is a community-run survey of web developers in Davao City and the wider Davao Region — students, freelancers, agency and product engineers, and anyone who ships for the web here. It runs once a year so we can see what actually changes.',

  /** Why answering is worth ten minutes. Concrete, not aspirational. */
  why: [
    'Davao rarely shows up in national or global developer surveys, so nobody can point to a number when it matters — in a salary negotiation, a hiring plan, a course syllabus, or a pitch for the region.',
    'The results go out as open data. No login wall, no lead form, no report you have to request.',
  ],

  /** The promises made before the consent question, stated plainly. */
  promises: [
    {
      title: 'Anonymous by design',
      body: 'No account, no IP address, and no user agent is stored with your answers. If you ask for the report, your email is kept in a separate table with no link back to what you said.',
    },
    {
      title: 'Almost everything is optional',
      body: 'Only consent and how you heard about the survey are required. Skip anything you would rather not answer — a blank is a perfectly good answer and it will not be counted against you.',
    },
    {
      title: 'Open results',
      body: REPORT_PROMISE,
    },
    {
      title: 'Your progress stays on this device',
      body: 'Answers are kept in your browser as you go so a refresh does not lose them. Nothing is sent until you press Submit, and the local copy is cleared once it is.',
    },
  ],
} as const

export const CLOSING = {
  /** What happens after submitting. Shown under the schema's own closing copy. */
  next: REPORT_PROMISE,
  /** Prompt on the completion screen. Recruitment is the ceiling on the sample. */
  shareLead:
    'One more thing that genuinely helps: pass it on. Who answers is the biggest limit on what this survey can claim, and the fastest way to fix that is someone you work with.',
}

/** Text pre-filled when sharing. Kept short enough to survive a repost. */
export function shareText(title: string): string {
  return `I just filled in ${title} — an anonymous, open-data survey of web developers in Davao. Takes about ${ESTIMATED_TIME}:`
}
