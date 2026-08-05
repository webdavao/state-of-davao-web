// Copy that is not a question, so the schema stays a pure question definition
// and this stays editable without a backend deploy. Counts, section names and
// status all come from the schema at runtime. Nothing here is derived data.

/**
 * Stated length. Must agree with what the consent section says: two different
 * numbers give a respondent reason to trust neither, and the schema's wording
 * is the frozen side. Re-time it when the question count moves.
 */
export const ESTIMATED_TIME = '10-15 minutes'

export const REPORT_PROMISE =
  'Every answer becomes part of a public, anonymised dataset and a written report, both free for anyone to read, quote and re-analyse.'

export const TAGLINE = 'An open, anonymous look at how we build for the web in Davao.'

export const LANDING = {
  intro:
    'This is a community-run survey of web developers in Davao City and the wider Davao Region: students, freelancers, agency and product engineers, and anyone who ships for the web here. It runs once a year so we can see what actually changes.',

  /**
   * Why answering is worth the time. This is for the community first: better
   * topics to cover, more people taking part, planning that can look further
   * than the next meetup. Not a bargaining chip, and not a complaint about
   * being missing from anyone else's survey.
   */
  why: [
    'It exists so the community has something concrete to work from. What people are building with, where they are in their careers and what they want more of is what shapes the topics events cover and how far ahead anyone can plan.',
    'The results go out as open data. No login wall, no lead form, no report you have to request.',
  ],

  promises: [
    {
      title: 'Anonymous by design',
      body: 'No account, no IP address, and no user agent is stored with your answers. If you ask for the report, your email is kept in a separate table with no link back to what you said.',
    },
    {
      title: 'Almost everything is optional',
      body: 'Only consent and how you heard about the survey are required. Skip anything you would rather not answer. A blank is a perfectly good answer and it will not be counted against you.',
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

export const CREDIT = {
  lead: 'Brought to you by',
  /** Same page the closing copy already links to. */
  url: 'https://www.facebook.com/pwapilipinasdavao',
}

export const CLOSING = {
  next: REPORT_PROMISE,
  shareLead:
    'One more thing that genuinely helps: pass it on. Who answers is the biggest limit on what this survey can claim, and the fastest way to fix that is someone you work with.',
}

/** Pre-filled when sharing. Short enough to survive a repost. */
export function shareText(title: string): string {
  return `I just filled in ${title}, an open data survey of the developer community in Davao. Takes about ${ESTIMATED_TIME}:`
}
