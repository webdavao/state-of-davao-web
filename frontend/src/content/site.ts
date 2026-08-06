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

export const TAGLINE = 'The Davao web scene, measured by the people who build it.'

export const LANDING = {
  intro:
    'This is a community-run survey of web developers in Davao City and the wider Davao Region: students, freelancers, agency and product engineers, and anyone who ships for the web here. It runs once a year so we can see what actually changes.',

  /** Why answering is worth the time. See the framing rule in the project docs. */
  why: [
    'It exists so the community can see itself clearly. What people are actually building with, what the work pays, what keeps getting in the way, and what everyone wants more of are all things people here have a hunch about and nobody has a number for.',
    'Whatever it finds comes back to you: the report, and the anonymised data behind it, free to read and free to reuse. No sign-up, no waiting list, no version you have to ask for.',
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
    demographics: 'Age and gender identity. Both optional, both skippable.',
    conclusion: 'How you found this, and where to send the report.',
  } as Record<string, string | undefined>,

  promises: [
    {
      title: 'Almost everything is optional',
      body: 'Only consent and how you heard about the survey are required. Skip anything you would rather not answer. A blank is a perfectly good answer and it will not be counted against you.',
    },
    {
      title: 'Your progress stays on this device',
      body: 'Answers are kept in your browser as you go so a refresh does not lose them, and that copy is cleared once you submit. Nothing you type is sent before you press Submit. Usage events, such as which step you are on and how many questions are answered, are sent as you go and never carry your answers.',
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
