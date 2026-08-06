// Copy that is not a question, so the schema stays a pure question definition
// and this stays editable without a backend deploy. Counts, section names and
// status all come from the schema at runtime. Nothing here is derived data.

/**
 * Stated length. Must agree with what the consent section says: two different
 * numbers give a respondent reason to trust neither, and the schema's wording
 * is the frozen side. Re-time it when the question count moves.
 */
export const ESTIMATED_TIME = '15 minutes'

export const REPORT_PROMISE =
  'Every answer becomes part of a public, anonymised dataset and a written report, both free for anyone to read, quote and re-analyse.'

export const TAGLINE = 'Our scene, in our own numbers.'

export const LANDING = {
  intro:
    'This is a community-run survey of everyone building for the web in Davao City and the wider region: students, freelancers, agency and product engineers, anyone who ships from here. We run it once a year so we can see what actually changes.',

  /** Why answering is worth the time. See the framing rule in CLAUDE.md. */
  why: [
    'We all have a hunch about what we build with, what the work pays, and what keeps getting in the way. Nobody has a number for it. That is what this is for.',
    'Whatever it finds comes straight back to you. The report and the anonymised data behind it are free to read and free to reuse. No sign-up, no waiting list.',
  ],

  /** Keyed by section key; a section with no entry shows only its title. */
  sectionBlurbs: {
    consent: 'What happens to your answers, and your consent to use them.',
    about_you: 'How you learned, what you do, and where you are based.',
    tech_stack: 'Languages, frameworks, databases, editors, hosting, and what you want to learn next.',
    ai: 'Whether you use AI tools, what for, and what your workplace allows.',
    work_career: 'Your job, where your employer is, pay, and what you want next.',
    community:
      'How the community is doing, events, what would make you stay, and hiring if that is part of your job.',
    demographics: 'Age and gender identity, both skippable.',
    conclusion: 'How you found this, any last thoughts, and where to send the report.',
  } as Record<string, string | undefined>,

  promises: [
    {
      title: 'It is anonymous',
      body: 'We do not ask for your name and we do not store your IP. We publish totals, never one answer on its own.',
    },
    {
      title: 'Almost everything is optional',
      body: 'Only consent and how you heard about us are required. Skip anything you would rather not answer. A blank is a real answer too.',
    },
    {
      title: 'Nothing is sent until you submit',
      body: 'Your answers stay in this browser as you go, so a refresh will not lose them, and are cleared once you submit. We can see which step people reach, never what they typed.',
    },
  ],
} as const

export const CREDIT = {
  lead: 'Run by',
  /** Same page the closing copy already links to. */
  url: 'https://www.facebook.com/pwapilipinasdavao',
}

export const CLOSING = {
  next: REPORT_PROMISE,
  shareLead:
    'One more thing that genuinely helps: pass it on. Who answers is the biggest limit on what this survey can say, and the fastest fix is the person sitting next to you.',
}

/** Pre-filled when sharing. Short enough to survive a repost. */
export function shareText(title: string): string {
  return `I just answered ${title}, an open survey of the dev community here in Davao. Takes about ${ESTIMATED_TIME}:`
}
