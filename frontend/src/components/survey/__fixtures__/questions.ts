import type { EditionSchema, Question } from '@/lib/survey-schema'

// Sample questions for Storybook, one per type. Kept close to the real 2026
// wording so stories show realistic label lengths and option counts — a matrix
// with two short rows would not reveal the layout problems a six-row one does.
//
// Only stories import this; it never reaches the app bundle.

export const singleChoice: Question = {
  key: 'experience_years',
  type: 'single_choice',
  title: 'How many years of professional coding experience do you have?',
  help: 'Full-time, part-time and steady freelance work all count.',
  required: true,
  options: [
    { key: 'student', label: "I'm a student / I have not worked professionally yet" },
    { key: 'lt_1', label: 'Less than 1 year' },
    { key: '1_2', label: '1-2 years' },
    { key: '3_5', label: '3-5 years' },
    { key: '6_10', label: '6-10 years' },
    { key: '11_plus', label: '11+ years' },
  ],
}

export const multiChoice: Question = {
  key: 'languages',
  type: 'multi_choice',
  title: 'Which programming/scripting languages have you worked with in the past year?',
  required: true,
  options: [
    { key: 'javascript', label: 'JavaScript' },
    { key: 'typescript', label: 'TypeScript' },
    { key: 'php', label: 'PHP' },
    { key: 'python', label: 'Python' },
    { key: 'go', label: 'Go' },
  ],
}

export const cappedMultiChoice: Question = {
  key: 'job_priorities',
  type: 'multi_choice',
  title: 'When considering a new job opportunity, what are the most important factors for you?',
  required: true,
  maxSelect: 3,
  minSelect: 3,
  options: [
    { key: 'compensation', label: 'Compensation and benefits' },
    { key: 'work_life_balance', label: 'Work-life balance' },
    { key: 'tech_stack', label: "The technologies I'll be working with (Tech Stack)" },
    { key: 'career_growth', label: 'Career growth and learning opportunities' },
    { key: 'culture', label: 'Company culture and positive work environment' },
  ],
}

/** Shuffled, with an escape pinned to the end and a write-in after it. */
export const shuffledMultiChoice: Question = {
  key: 'communities',
  type: 'multi_choice',
  title: 'Which local tech communities do you follow or take part in?',
  required: false,
  shuffle: true,
  allowOther: true,
  otherLabel: 'Another community',
  options: [
    { key: 'aws_davao', label: 'AWS User Group Davao' },
    { key: 'devcon_davao', label: 'DEVCON Davao' },
    { key: 'durianpy', label: 'DurianPy' },
    { key: 'gdg_davao', label: 'GDG Davao' },
    { key: 'ux_davao', label: 'UX Davao' },
    { key: 'web_davao', label: 'webDavao' },
    { key: 'wordpress_davao', label: 'WordPress Davao' },
    { key: 'none', label: 'None of these', pin: true },
  ],
}

/** Every point labelled, which is how both live scales are configured. */
export const labelledScale: Question = {
  key: 'community_health_rating',
  type: 'scale',
  title: 'Overall, how would you rate the Davao web development community right now?',
  required: false,
  scale: {
    min: 1,
    max: 5,
    minLabel: 'Struggling',
    maxLabel: 'Thriving',
    labels: ['Struggling', 'Getting by', 'Steady', 'Growing', 'Thriving'],
  },
}

export const consent: Question = {
  key: 'consent',
  type: 'boolean',
  role: 'consent',
  title:
    'I understand the purpose of this survey and consent to my anonymous answers being used in the State of Davao Web 2026 report.',
  required: true,
  lead: {
    title: 'Consent',
    body: 'Please confirm before you continue.',
  },
}

export const scale: Question = {
  key: 'job_satisfaction',
  type: 'scale',
  title: 'Overall, how satisfied are you with your current job?',
  required: true,
  scale: { min: 1, max: 5, minLabel: 'Very dissatisfied', maxLabel: 'Very satisfied' },
}

export const matrix: Question = {
  key: 'frontend_frameworks',
  type: 'matrix',
  title: 'How would you describe your experience with each of these frontend tools?',
  required: true,
  multiple: false,
  rows: [
    { key: 'react', label: 'React' },
    { key: 'vue', label: 'Vue.js' },
    { key: 'angular', label: 'Angular' },
    { key: 'svelte', label: 'Svelte' },
    { key: 'solidjs', label: 'SolidJS' },
    { key: 'vanilla_js', label: 'Vanilla JS' },
  ],
  columns: [
    { key: 'use_again', label: 'I use it and would use it again' },
    { key: 'not_again', label: "I've used it, but would NOT use it again" },
    { key: 'want_to_learn', label: 'I want to learn it' },
    { key: 'not_interested', label: "I'm not interested in it" },
    { key: 'never_heard', label: "I've never heard of it" },
  ],
}

export const shortText: Question = {
  key: 'biggest_challenge',
  type: 'text',
  title: 'What is the single biggest challenge for web developers in Davao City today?',
  help: 'One sentence is fine. Specific beats general.',
  required: true,
}

export const longText: Question = {
  key: 'final_thoughts',
  type: 'long_text',
  title: "Any final thoughts about the state of the web development scene in Davao?",
  required: false,
  lead: { title: 'Final thoughts' },
}

export const email: Question = {
  key: 'report_email',
  type: 'email',
  role: 'report_email',
  title: 'Email address',
  help: 'Optional. Stored separately from your answers and never linked to them.',
  required: false,
}

/** A type no build knows about, for the unsupported-type fallback. */
export const unknownType = {
  key: 'future_type',
  type: 'ranking',
  title: 'Rank these in order of preference',
  required: true,
} as unknown as Question

/** Two short steps, enough to exercise progress, validation and submit. */
export const miniSchema: EditionSchema = {
  edition: '2026',
  version: '2026.1-storybook',
  title: 'State of Davao Web 2026',
  status: 'open',
  sections: [
    {
      key: 'consent',
      title: 'Privacy and consent',
      description:
        'This survey is anonymous. Nothing that could identify you is stored with your answers.\n\n- Results are published only in aggregate.\n- Almost every question is optional.',
      questions: [consent],
    },
    {
      key: 'about_you',
      title: 'About you',
      note: 'Your answers are anonymous, and are only ever reported in aggregate.',
      questions: [singleChoice, scale],
    },
    {
      key: 'wrap_up',
      title: 'Before you go',
      questions: [longText, email],
    },
  ],
  closing: {
    title: 'Daghang salamat!',
    body: 'Your time and your answers are what make this report possible.',
  },
}

/** Single-choice with a write-in, as `primary_editor` ships. */
export const singleChoiceWithOther: Question = {
  key: 'primary_editor',
  type: 'single_choice',
  title: 'What is your primary code editor?',
  required: false,
  allowOther: true,
  options: [
    { key: 'vscode', label: 'Visual Studio Code' },
    { key: 'jetbrains', label: 'JetBrains IDEs (WebStorm, PhpStorm, etc.)' },
    { key: 'neovim', label: 'Neovim / Vim' },
    { key: 'cursor', label: 'Cursor' },
    { key: 'zed', label: 'Zed' },
  ],
}

/** Multi-choice with a write-in, as `languages` ships. */
export const multiChoiceWithOther: Question = {
  ...multiChoice,
  allowOther: true,
}
