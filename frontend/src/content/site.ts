// Copy that is not a question, so the schema stays a pure question definition
// and this stays editable without a backend deploy. Counts, section names and
// status all come from the schema at runtime. Nothing here is derived data.

/**
 * Stated length. Must agree with what the consent section says: two different
 * numbers give a respondent reason to trust neither, and the schema's wording
 * is the frozen side. Re-time it when the question count moves.
 */
export const ESTIMATED_TIME = '15 minutes'

export const TAGLINE = "Davao's web scene, in its own numbers."

export const LANDING = {
  intro:
    "Davao's tech talent pool, especially those who work on the web, is increasing and is becoming more developed every year. As the industry matures, we want to know more about the languages and tools they build with, the features they actually ship, how a career here gets made and what it pays, and what the community still needs.",

  /**
   * The answer to `intro`, so it has to keep an explicit hook back to it: read
   * cold, "This is a community-run survey" has nothing to point at.
   */
  why: [
    "That's what this survey is for. It's community-run and open to everyone building for the web in Davao City and the wider region: students, freelancers, agency and product engineers, anyone who ships from here. We run it once a year so we can see what actually changes.",
  ],

  /** Keyed by section key; a section with no entry shows only its title. */
  sectionBlurbs: {
    consent: 'What happens to your answers, your consent to use them, and how you found us.',
    about_you: 'How you learned, what you do, and where you are based.',
    tech_stack: 'Languages, frameworks, databases, editors, hosting, and what you want to learn next.',
    ai: 'Whether you use AI tools, what for, and what your workplace allows.',
    community:
      'How the community is doing, events, what would make you stay, and hiring if that is part of your job.',
    work_career: 'Your job, where your employer is, pay, and what you want next.',
    demographics: 'Age and gender identity, both skippable.',
    conclusion: 'Any last thoughts, and where to send the report.',
  } as Record<string, string | undefined>,

  promises: [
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
  /** Same destination the closing copy links to. */
  url: 'https://webdavao.org',
  about:
    'We are a hub for web developers, designers and enthusiasts in Davao City and the wider Davao region. You will find us running meetups, workshops and anything else fun and awesome about the web. Part of [PWA Pilipinas](https://pwapilipinas.org).',
  contactLead: 'Questions about the survey?',
  /** `id` picks the mark in `SiteFooter`, so a new entry needs one there too. */
  contacts: [
    { id: 'facebook', label: 'facebook.com/webdavao', href: 'https://facebook.com/webdavao' },
    { id: 'email', label: 'davao@pwapilipinas.org', href: 'mailto:davao@pwapilipinas.org' },
  ],
} as const

export const CLOSING = {
  next:
    'After the survey ends, we will publish a report along with the anonymised dataset compiled from your answers. Both are free for anyone to read, quote and re-analyse.',
  /** The card's own call to action: where the report will actually turn up. */
  follow: 'Follow webDavao for updates',
  shareLead:
    'One more thing that genuinely helps: pass it on. Who answers is the biggest limit on what this survey can say, and the fastest fix is the person sitting next to you.',
}

/**
 * The badge offered on the closing screen.
 *
 * One claim link serves everyone and anyone holding it can redeem it, so this
 * copy must not say the badge attests that its holder answered.
 */
export const BADGE = {
  trigger: 'Claim your badge',
  title: 'Your badge',
  lead: 'A small thing to mark it. Post it, print it, or keep it somewhere quiet.',
  /** The Davi wordmark follows it and supplies the name. */
  claim: 'Redeem via',
  download: 'Download image',
  alt: 'Badge for taking part in the State of Davao Web survey',
}

/**
 * Where a share panel is being shown. The pre-filled text is first person, so
 * only somebody who reached the end can say they answered it.
 */
export type ShareSurface = 'landing' | 'complete'

export const SHARE = {
  title: 'Share',
  action: 'Share it',
  lead: {
    landing:
      'The more of us who answer, the more this can actually say. Know someone else who builds for the web here? Send it their way.',
    complete: 'One link, and the next person building for the web here gets counted too.',
  } as Record<ShareSurface, string>,
  targetsLead: 'Or share it through',
  copyLabel: 'Copy link to the survey',
  /** Appended only where a post is searchable by them. In a message or an
      email they are noise, which is why they are not part of `shareText`. */
  hashtags: '#StateOfDavaoWeb2026 #webDavao',
}

/** Pre-filled when sharing. Short enough to survive a repost. */
export function shareText(title: string, surface: ShareSurface = 'complete'): string {
  if (surface === 'landing') {
    return `${title} is open: an anonymous survey of everyone building for the web in Davao and the region. Takes about ${ESTIMATED_TIME}.`
  }
  return `I just answered ${title}, an open survey of the dev community here in Davao. Takes about ${ESTIMATED_TIME}.`
}
