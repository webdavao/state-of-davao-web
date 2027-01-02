export const ACTIVE_EDITION = '2026'

/** Shared, so the landing page and the form key the same React Query entry. */
export const EDITION = import.meta.env.VITE_SURVEY_EDITION || ACTIVE_EDITION

export const SURVEY_TITLE = 'State of Davao Web 2026'

/** Must agree with the consent section in backend/schema/2026.json. */
export const ESTIMATED_TIME = '15 minutes'

export const DEFAULT_DESCRIPTION =
  "Davao's tech talent pool is growing. An anonymous survey of what we build with, what a career here pays, and what the community needs. About 15 minutes, almost every question optional."

export const SOCIAL_DESCRIPTION =
  "Davao's tech talent pool is growing. What we build with, what a career here pays, and what the community needs. Anonymous, about 15 minutes, results published openly."

export const OG_IMAGE = 'https://state.webdavao.org/brand/og.png'

export interface SurveySectionOverview {
  key: string
  title: string
  blurb?: string
  questionCountLabel: string
}

/**
 * Static overview matching backend/schema/2026.json in exact order so `/`
 * avoids fetching and traversing the full survey schema. Verified by
 * `edition.test.ts`.
 */
export const SURVEY_SECTIONS_OVERVIEW: readonly SurveySectionOverview[] = [
  {
    key: 'consent',
    title: 'Privacy and consent',
    blurb: 'What happens to your answers, your consent to use them, and how you found us.',
    questionCountLabel: '2 questions',
  },
  {
    key: 'about_you',
    title: 'Your background',
    blurb: 'How you learned, what you do, and where you are based.',
    questionCountLabel: '7 questions',
  },
  {
    key: 'tech_stack',
    title: 'Your stack',
    blurb: 'Languages, frameworks, databases, editors, hosting, and what you want to learn next.',
    questionCountLabel: '9 questions',
  },
  {
    key: 'ai',
    title: 'AI in your workflow',
    blurb: 'Whether you use AI tools, what for, and what your workplace allows.',
    questionCountLabel: '1–6 questions',
  },
  {
    key: 'community',
    title: 'The Davao community',
    blurb:
      'How the community is doing, events, what would make you stay, and hiring if that is part of your job.',
    questionCountLabel: '8–10 questions',
  },
  {
    key: 'work_career',
    title: 'Work and career',
    blurb: 'Your job, where your employer is, pay, and what you want next.',
    questionCountLabel: '7–8 questions',
  },
  {
    key: 'demographics',
    title: 'About you',
    blurb: 'Age and gender identity, both skippable.',
    questionCountLabel: '2 questions',
  },
  {
    key: 'conclusion',
    title: 'Before you go',
    blurb: 'Any last thoughts, and where to send the report.',
    questionCountLabel: '2 questions',
  },
] as const
