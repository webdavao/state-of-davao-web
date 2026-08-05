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
  help: 'This includes full-time, part-time, and consistent freelance work.',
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
  title: 'Which programming/scripting languages have you used significantly in the past year?',
  help: 'Check all that apply',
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
  help: 'Please select your top three',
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

export const consent: Question = {
  key: 'consent',
  type: 'boolean',
  role: 'consent',
  title:
    "I understand the purpose and consent to my anonymous data being used for the 'State of the Davao Web 2026' report.",
  required: true,
  lead: {
    title: 'Your Consent',
    body: 'Please confirm you understand and agree before proceeding.',
  },
}

export const scale: Question = {
  key: 'job_satisfaction',
  type: 'scale',
  title: 'Overall, how satisfied are you with your current job?',
  help: 'Please rate on a scale of 1 to 5',
  required: true,
  scale: { min: 1, max: 5, minLabel: 'Very Dissatisfied', maxLabel: 'Very Satisfied' },
}

export const matrix: Question = {
  key: 'frontend_frameworks',
  type: 'matrix',
  title: 'Frontend Frameworks & Libraries',
  help: 'For each of the following, select the option that best describes your experience with it.',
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
  help: 'Please be as specific as possible.',
  required: true,
}

export const longText: Question = {
  key: 'final_thoughts',
  type: 'long_text',
  title: "Any final thoughts about the state of the web development scene in Davao?",
  required: false,
  lead: { title: 'Final Thoughts' },
}

export const email: Question = {
  key: 'report_email',
  type: 'email',
  role: 'report_email',
  title: 'Email Address',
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
      title: 'Your Privacy is Our Priority',
      description:
        'We take your privacy seriously.\n\n- **This survey is 100% anonymous.**\n- All data is aggregated for the final report.',
      questions: [consent],
    },
    {
      key: 'about_you',
      title: 'About You (The "Who")',
      description: 'This section helps us understand the different segments in our community.',
      note: 'Remember, all of your answers are completely anonymous.',
      questions: [singleChoice, scale],
    },
    {
      key: 'wrap_up',
      title: 'Conclusion & Follow-up',
      description: "You're almost done!",
      questions: [longText, email],
    },
  ],
  closing: {
    title: "You're All Set! Thank You.",
    body: 'Daghang salamat! Your time and insights are what make this project possible.',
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
