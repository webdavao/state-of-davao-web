import type { EditionReleasePayload, EditionReleaseSummary } from './results-schema'

/**
 * STRICTLY SYNTHETIC DEMO FIXTURE.
 *
 * Used exclusively in Storybook stories, unit tests, and local development when
 * VITE_REPORT_PREVIEW=synthetic is explicitly set. Every count, band, hash, and
 * theme below is fictional placeholder data — never real 2026 survey results.
 */
const DEMO_LICENSE = {
  name: 'CC BY 4.0',
  url: 'https://creativecommons.org/licenses/by/4.0/',
} as const

export const SYNTHETIC_DEMO_SUMMARY: EditionReleaseSummary = {
  edition: '2026',
  title: 'State of Davao Web 2026',
  latestVersion: 'v1',
  versions: ['v1'],
  publishedAt: '2027-01-20T08:00:00Z',
  fieldworkLabel: 'August 2026 – January 2027',
  verifiedResponses: 48,
  license: DEMO_LICENSE,
}

export const SYNTHETIC_DEMO_RELEASE: EditionReleasePayload = {
  edition: '2026',
  latestVersion: 'v1',
  versions: ['v1'],
  manifest: {
    edition: '2026',
    version: 'v1',
    title: 'State of Davao Web 2026',
    publishedAt: '2027-01-20T08:00:00Z',
    fieldworkLabel: 'August 2026 – January 2027',
    fieldworkStart: '2026-08-15',
    fieldworkEnd: '2027-01-15',
    verifiedResponses: 48,
    kThreshold: 5,
    suppressedCells: 14,
    aggregateRows: 112,
    recordLevelPublished: false,
    license: DEMO_LICENSE,
    exportCommit: 'demo00000000',
    shuffleSeed: 'synthetic-preview-seed',
    isSyntheticDemo: true,
    schemaCohorts: [
      {
        label: 'Initial instrument',
        schemaHash: 'demo1a2b3c4d5e6f7890abcdef1234567890abcdef1234567890abcdef123456',
        fieldworkWindow: 'Aug 15 – Oct 20, 2026',
        responses: 19,
        notes: 'Did not yet include the workplace AI policy question.',
      },
      {
        label: 'Revised instrument',
        schemaHash: 'demo9f8e7d6c5b4a3210fedcba0987654321fedcba0987654321fedcba098765',
        fieldworkWindow: 'Oct 21, 2026 – Jan 15, 2027',
        responses: 29,
        notes: 'Added workplace AI policy and clarified remote employer region options.',
      },
    ],
    files: [
      {
        name: 'aggregates.csv',
        description: 'One-way aggregate counts with k = 5 small-cell suppression flags.',
        format: 'CSV',
        sizeBytes: 9840,
        sha256: '000000000000000000000000000000000000000000000000000000000000demo',
      },
      {
        name: 'codebook.json',
        description: 'Question keys, option labels, and schema revision cohort mappings.',
        format: 'JSON',
        sizeBytes: 24310,
        sha256: '111111111111111111111111111111111111111111111111111111111111demo',
      },
      {
        name: 'report.md',
        description: 'Plain Markdown edition of the published report for archival reading.',
        format: 'Markdown',
        sizeBytes: 18420,
        sha256: '222222222222222222222222222222222222222222222222222222222222demo',
      },
      {
        name: 'methodology.md',
        description: 'Fieldwork timeline, opt-in framing, and mid-field cohort documentation.',
        format: 'Markdown',
        sizeBytes: 6410,
        sha256: '333333333333333333333333333333333333333333333333333333333333demo',
      },
      {
        name: 'disclosure.md',
        description: 'Small-cell suppression rules, residual risk review, and privacy audit.',
        format: 'Markdown',
        sizeBytes: 8120,
        sha256: '444444444444444444444444444444444444444444444444444444444444demo',
      },
      {
        name: 'manifest.json',
        description: 'Machine-readable bundle metadata, schema hashes, and file checksums.',
        format: 'JSON',
        sizeBytes: 3180,
        sha256: '555555555555555555555555555555555555555555555555555555555555demo',
      },
    ],
    changelog: [
      {
        version: 'v1',
        date: '2027-01-20',
        summary: 'Synthetic demo bundle for design preview and accessibility testing.',
      },
    ],
  },
  report: {
    edition: '2026',
    version: 'v1',
    title: 'State of Davao Web 2026',
    subtitle:
      'Synthetic preview of the inaugural participant-observation report covering tools, work arrangements, mentorship demand, and event barriers across Davao’s web community.',
    publishedAt: '2027-01-20T08:00:00Z',
    fieldworkLabel: 'August 2026 – January 2027',
    verifiedResponses: 48,
    kThreshold: 5,
    isSyntheticDemo: true,
    optInCaveat:
      'Recruitment for this preview dataset represents an opt-in community snapshot of 48 synthetic responses. Every figure reports counts out of the respondents asked that specific question, never city-wide estimates.',
    takeaways: [
      {
        id: 'mentorship',
        finding: 'Mentorship ranked as the clearest unmet community need.',
        basis: '29 of 46 respondents asked selected structured mentorship or code-review circles.',
        action: 'Pilot a quarterly paired mentorship cohort with volunteer local seniors.',
        sectionId: 'community-needs',
      },
      {
        id: 'scheduling',
        finding: 'Schedule conflicts outpaced travel as the main barrier to local events.',
        basis: '26 of 45 respondents asked pointed to weekday evening timing or shift overlaps.',
        action: 'Alternate Saturday afternoon workshops with shorter weekday evening sessions.',
        sectionId: 'event-barriers',
      },
      {
        id: 'stack',
        finding: 'TypeScript and React lead among participants, alongside steady PHP and Python use.',
        basis: '34 of 48 selected TypeScript and 31 of 48 selected React in a multi-select question.',
        action: 'Share practical cross-stack talks spanning frontend tooling, Laravel, and Python APIs.',
        sectionId: 'languages',
      },
      {
        id: 'cohorts',
        finding: 'Mid-field AI policy answers cover the revised cohort only.',
        basis: '29 respondents saw the added workplace AI policy question; 19 completed the earlier revision.',
        action: 'Freeze question additions before fieldwork starts for the 2027 edition.',
        sectionId: 'ai-policy',
      },
    ],
    commitments: [
      {
        title: 'Mentorship circle pilot',
        timeline: 'Q2 2027',
        detail:
          'Open a small, structured mentorship batch pairing early-career web builders with experienced Davao engineers for eight weeks of portfolio and architecture feedback.',
      },
      {
        title: 'Flexible event calendar',
        timeline: 'Starting March 2027',
        detail:
          'Publish dates four weeks ahead and test alternating Saturday afternoon build sessions alongside focused evening talks.',
      },
      {
        title: 'Broader 2027 outreach',
        timeline: 'Before August 2027',
        detail:
          'Coordinate partner announcements with schools, agencies, and sibling Davao developer groups earlier in the year to widen participation.',
      },
    ],
    chapters: [
      {
        id: 'key-takeaways',
        title: 'Key takeaways & community actions',
        lead: 'What stood out in this inaugural opt-in cohort, paired with the concrete follow-ups webDavao is taking before the next edition.',
        sections: [],
      },
      {
        id: 'who-answered',
        title: 'Who answered & reach',
        lead: 'Because recruitment ran through local communities and word of mouth, reading every later finding alongside who participated keeps the context honest.',
        sections: [
          {
            id: 'primary-role',
            questionKey: 'primary_role',
            title: 'Primary role in web work',
            summary:
              'Full-stack engineers formed the largest group among participants who answered, followed by frontend developers and students or career shifters.',
            status: 'published',
            presentation: 'bars_and_table',
            asked: 48,
            items: [
              { key: 'fullstack', label: 'Full-stack developer', count: 18, sharePct: 37.5, barWidthPct: 100, suppressed: false },
              { key: 'frontend', label: 'Frontend developer', count: 11, sharePct: 22.9, barWidthPct: 61.1, suppressed: false },
              { key: 'student', label: 'Student / learning web dev', count: 8, sharePct: 16.7, barWidthPct: 44.4, suppressed: false },
              { key: 'backend', label: 'Backend developer', count: 6, sharePct: 12.5, barWidthPct: 33.3, suppressed: false },
              {
                key: 'other_roles',
                label: 'Other roles (design, QA, DevOps)',
                count: 5,
                sharePct: 10.4,
                barWidthPct: 27.8,
                suppressed: false,
                note: 'Merged to satisfy k = 5.',
              },
            ],
          },
          {
            id: 'experience-band',
            questionKey: 'experience_years',
            title: 'Years building for the web',
            summary:
              'Most participants reported one to five years of experience, with smaller groups at either end of the tenure range.',
            status: 'coarsened',
            presentation: 'bars_and_table',
            asked: 47,
            coarsenedNote:
              'Adjacent tenure bands above five years are combined into a single 6+ years row so smaller senior cohorts clear the k = 5 threshold.',
            items: [
              { key: 'lt_1', label: 'Under 1 year', count: 9, sharePct: 19.1, barWidthPct: 60, suppressed: false },
              { key: 'y_1_2', label: '1 to 2 years', count: 14, sharePct: 29.8, barWidthPct: 93.3, suppressed: false },
              { key: 'y_3_5', label: '3 to 5 years', count: 15, sharePct: 31.9, barWidthPct: 100, suppressed: false },
              { key: 'y_6_plus', label: '6 years or more', count: 9, sharePct: 19.1, barWidthPct: 60, suppressed: false },
            ],
          },
          {
            id: 'discovery-channel',
            questionKey: 'heard_from',
            title: 'How participants heard about the survey',
            summary:
              'Community social pages and direct invites from peers accounted for most reach in this synthetic sample.',
            status: 'published',
            presentation: 'bars_and_table',
            asked: 48,
            items: [
              { key: 'social', label: 'webDavao social page', count: 20, sharePct: 41.7, barWidthPct: 100, suppressed: false },
              { key: 'peer', label: 'Colleague or friend', count: 14, sharePct: 29.2, barWidthPct: 70, suppressed: false },
              { key: 'partner', label: 'Partner Davao tech group', count: 9, sharePct: 18.8, barWidthPct: 45, suppressed: false },
              { key: 'event', label: 'Local meetup or workshop', count: 5, sharePct: 10.4, barWidthPct: 25, suppressed: false },
            ],
          },
        ],
      },
      {
        id: 'stack-and-ai',
        title: 'Stack, tools & AI workflows',
        lead: 'Languages, frameworks, and day-to-day AI adoption reported by participants. Multi-select percentages divide by respondents asked each question, so totals exceed 100%.',
        sections: [
          {
            id: 'languages',
            questionKey: 'languages',
            title: 'Languages used regularly',
            summary:
              'TypeScript, JavaScript, HTML/CSS, and PHP led regular use among participants, with Python close behind.',
            status: 'published',
            presentation: 'bars_and_table',
            multipleChoice: true,
            asked: 48,
            footnote: 'Multiple selections allowed. Write-in entries below k = 5 are omitted from aggregate bars.',
            items: [
              { key: 'js', label: 'JavaScript', count: 38, sharePct: 79.2, barWidthPct: 100, suppressed: false },
              { key: 'ts', label: 'TypeScript', count: 34, sharePct: 70.8, barWidthPct: 89.5, suppressed: false },
              { key: 'sql', label: 'SQL', count: 25, sharePct: 52.1, barWidthPct: 65.8, suppressed: false },
              { key: 'php', label: 'PHP', count: 19, sharePct: 39.6, barWidthPct: 50, suppressed: false },
              { key: 'python', label: 'Python', count: 16, sharePct: 33.3, barWidthPct: 42.1, suppressed: false },
              { key: 'go', label: 'Go', count: 7, sharePct: 14.6, barWidthPct: 18.4, suppressed: false },
            ],
          },
          {
            id: 'frameworks',
            questionKey: 'frameworks',
            title: 'Web frameworks shipped in the past year',
            summary:
              'React led among responding builders, alongside Vue, Laravel, and Next.js. Rare single-mention frameworks remain withheld.',
            status: 'published',
            presentation: 'bars_and_table',
            multipleChoice: true,
            asked: 46,
            items: [
              { key: 'react', label: 'React', count: 31, sharePct: 67.4, barWidthPct: 100, suppressed: false },
              { key: 'nextjs', label: 'Next.js', count: 18, sharePct: 39.1, barWidthPct: 58.1, suppressed: false },
              { key: 'laravel', label: 'Laravel', count: 16, sharePct: 34.8, barWidthPct: 51.6, suppressed: false },
              { key: 'vue', label: 'Vue', count: 14, sharePct: 30.4, barWidthPct: 45.2, suppressed: false },
              { key: 'tailwind', label: 'Astro / static site tools', count: 9, sharePct: 19.6, barWidthPct: 29, suppressed: false },
              {
                key: 'svelte',
                label: 'Svelte / SvelteKit',
                count: null,
                sharePct: null,
                barWidthPct: 0,
                suppressed: true,
              },
              {
                key: 'nuxt',
                label: 'Nuxt',
                count: null,
                sharePct: null,
                barWidthPct: 0,
                suppressed: true,
              },
            ],
          },
          {
            id: 'ai-policy',
            questionKey: 'workplace_ai_policy',
            title: 'Workplace AI tool policy',
            summary:
              'Among the revised-instrument cohort asked this question, most participants said AI coding tools were either encouraged or allowed with review.',
            status: 'published',
            presentation: 'bars_and_table',
            asked: 29,
            notAsked: 19,
            cohortNote:
              'Added partway through fieldwork. Only the 29 respondents who answered the revised instrument were shown this question; the earlier 19 are marked NOT_ASKED rather than skipped.',
            items: [
              { key: 'encouraged', label: 'Encouraged for daily work', count: 12, sharePct: 41.4, barWidthPct: 100, suppressed: false },
              { key: 'allowed_guidelines', label: 'Allowed with guidelines', count: 11, sharePct: 37.9, barWidthPct: 91.7, suppressed: false },
              { key: 'unclear', label: 'No written policy / unsure', count: 6, sharePct: 20.7, barWidthPct: 50, suppressed: false },
            ],
          },
        ],
      },
      {
        id: 'work-and-pay',
        title: 'Work, employers & pay',
        lead: 'Where employers are based, working arrangements, and compensation bands. Sensitive distributions are coarsened or withheld wherever groups fall below k = 5.',
        sections: [
          {
            id: 'employer-location',
            questionKey: 'employer_location',
            title: 'Where employers or main clients are based',
            summary:
              'Participants split fairly evenly between Davao-based teams, other Philippine hubs, and remote employers abroad.',
            status: 'published',
            presentation: 'bars_and_table',
            asked: 42,
            items: [
              { key: 'davao', label: 'Davao Region', count: 16, sharePct: 38.1, barWidthPct: 100, suppressed: false },
              { key: 'remote_intl', label: 'Outside the Philippines (remote)', count: 15, sharePct: 35.7, barWidthPct: 93.8, suppressed: false },
              { key: 'remote_ph', label: 'Elsewhere in the Philippines', count: 11, sharePct: 26.2, barWidthPct: 68.8, suppressed: false },
            ],
          },
          {
            id: 'salary-bands',
            questionKey: 'monthly_salary_php',
            title: 'Gross monthly pay bands (PHP)',
            summary:
              'Reported monthly pay spanned a wide range across local and remote arrangements. Upper and lower tails are merged into broad bands to preserve anonymity.',
            status: 'coarsened',
            presentation: 'bars_and_table',
            asked: 36,
            coarsenedNote:
              'Detailed salary brackets are coarsened into three broad PHP bands because sparse upper and lower brackets fell below k = 5.',
            footnote: 'Excludes students without paid work and respondents who chose to skip pay.',
            items: [
              { key: 'under_40k', label: 'Under ₱40,000', count: 13, sharePct: 36.1, barWidthPct: 92.9, suppressed: false },
              { key: 'band_40_100k', label: '₱40,000 – ₱99,999', count: 14, sharePct: 38.9, barWidthPct: 100, suppressed: false },
              { key: 'over_100k', label: '₱100,000 and above', count: 9, sharePct: 25, barWidthPct: 64.3, suppressed: false },
            ],
          },
          {
            id: 'hiring-budget',
            questionKey: 'hiring_budget_range',
            title: 'Expected hiring budget for senior roles',
            summary:
              'This breakdown is withheld because fewer than five respondents reached the hiring-lead branch and answered the budget prompt.',
            status: 'withheld',
            presentation: 'table_only',
            asked: 7,
            withheldReason:
              'Only respondents who marked hiring responsibilities saw this question. Splitting 7 answers across salary brackets produces cells below k = 5, so the entire distribution is withheld to prevent back-calculation.',
            items: [],
          },
        ],
      },
      {
        id: 'community-and-hiring',
        title: 'Community, events & hiring',
        lead: 'Signals for how webDavao and partner communities can make local gatherings more useful and reachable, plus synthesized non-attributable open-text themes.',
        sections: [
          {
            id: 'community-needs',
            questionKey: 'community_wants',
            title: 'What participants want from the local web community',
            summary:
              'Structured mentorship, hands-on build sessions, and portfolio or career reviews ranked highest among responding members.',
            status: 'published',
            presentation: 'bars_and_table',
            multipleChoice: true,
            asked: 46,
            items: [
              { key: 'mentorship', label: 'Mentorship & code-review circles', count: 29, sharePct: 63, barWidthPct: 100, suppressed: false },
              { key: 'workshops', label: 'Hands-on weekend workshops', count: 24, sharePct: 52.2, barWidthPct: 82.8, suppressed: false },
              { key: 'career', label: 'Career & portfolio feedback', count: 19, sharePct: 41.3, barWidthPct: 65.5, suppressed: false },
              { key: 'lightning', label: 'Short community lightning talks', count: 15, sharePct: 32.6, barWidthPct: 51.7, suppressed: false },
              { key: 'socials', label: 'Casual builder meetups', count: 12, sharePct: 26.1, barWidthPct: 41.4, suppressed: false },
            ],
          },
          {
            id: 'event-barriers',
            questionKey: 'event_barriers',
            title: 'Barriers that keep people from attending events',
            summary:
              'Timing conflicts topped the list, followed by venue distance or commute time and finding out too late to adjust schedules.',
            status: 'published',
            presentation: 'bars_and_table',
            multipleChoice: true,
            asked: 45,
            items: [
              { key: 'schedule', label: 'Weekday evening or shift conflicts', count: 26, sharePct: 57.8, barWidthPct: 100, suppressed: false },
              { key: 'commute', label: 'Traffic or distance to venue', count: 20, sharePct: 44.4, barWidthPct: 76.9, suppressed: false },
              { key: 'notice', label: 'Short notice before event dates', count: 14, sharePct: 31.1, barWidthPct: 53.8, suppressed: false },
              { key: 'topics', label: 'Topics felt too introductory or narrow', count: 9, sharePct: 20, barWidthPct: 34.6, suppressed: false },
            ],
          },
          {
            id: 'open-text-themes',
            title: 'Synthesized themes from open-text responses',
            summary:
              'Open-ended answers are read privately, detached from every demographic field, and summarized below as broad themes without verbatim quotes.',
            status: 'published',
            presentation: 'themes',
            asked: 22,
            footnote:
              'No verbatim quotes are published because phrasing and local references can identify an author in a small city community.',
            themes: [
              {
                id: 'theme-mentorship-bridge',
                title: 'Bridging the gap from tutorials to shipped work',
                summary:
                  'Multiple respondents described a steep jump between school projects or online courses and production codebases, asking for guided reviews and realistic project walkthroughs.',
                signalLabel: 'Recurring theme',
                actionTakeaway: 'Shape the mentorship pilot around real repository reviews rather than slide lectures.',
              },
              {
                id: 'theme-predictable-schedule',
                title: 'Earlier announcements and weekend options',
                summary:
                  'Builders juggling night shifts, agency deadlines, or commutes from outside downtown asked for calendar invites several weeks ahead and occasional Saturday afternoon formats.',
                signalLabel: 'Recurring theme',
                actionTakeaway: 'Publish a quarterly schedule draft with alternating time slots.',
              },
              {
                id: 'theme-local-visibility',
                title: 'Visibility for Davao engineering teams',
                summary:
                  'Several entries suggested showcasing what local teams actually build in Davao so students and mid-level developers can discover options beyond relocation.',
                signalLabel: 'Moderate theme',
                actionTakeaway: 'Invite local teams to share architecture case studies at upcoming meetups.',
              },
            ],
          },
        ],
      },
      {
        id: 'methodology-and-disclosure',
        title: 'Methodology, disclosure & open data',
        lead: 'How responses were collected, which privacy protections apply before anything is published, and where to inspect the immutable aggregate bundle.',
        sections: [
          {
            id: 'schema-cohorts',
            title: 'Fieldwork revision cohorts',
            summary:
              'Two schema revisions were served during the fieldwork window. Cohort counts keep newly added questions separated from skipped answers.',
            status: 'published',
            presentation: 'table_only',
            asked: 48,
            items: [
              {
                key: 'cohort_1',
                label: 'Initial instrument (Aug 15 – Oct 20, 2026)',
                count: 19,
                sharePct: 39.6,
                barWidthPct: 65.5,
                suppressed: false,
                note: 'Preceded the workplace AI policy question.',
              },
              {
                key: 'cohort_2',
                label: 'Revised instrument (Oct 21, 2026 – Jan 15, 2027)',
                count: 29,
                sharePct: 60.4,
                barWidthPct: 100,
                suppressed: false,
                note: 'Includes all published questions.',
              },
            ],
          },
        ],
      },
    ],
    methodologySummary: [
      'Recruitment was open and opt-in through webDavao channels, partner tech communities in Davao, and peer sharing. There was no sampling frame and no weighting, so counts describe participants who answered each question rather than all developers in the region.',
      'Almost every question was optional except informed consent and how respondents heard about the survey. Item denominators reflect respondents eligible and asked for each question.',
      'Each stored response carried a cryptographic hash of the schema revision shown to that respondent so mid-field edits decode accurately and unasked items stay flagged as NOT_ASKED.',
    ],
    disclosureSummary: [
      'No account, IP address, user agent, or submission timestamp is stored with survey responses. Report-release email signups live in a separate table that is never read during export.',
      'Only one-way aggregate counts are published. No record-level CSV is released, because combining demographic and stack columns can re-identify individuals in a city-scale cohort.',
      'Every published cell enforces k = 5 with complementary suppression so withheld counts cannot be reconstructed from totals or row differences. Open text is synthesized into non-attributable themes with zero verbatim quotes.',
    ],
    limitations: [
      'Small inaugural sample size widens uncertainty; treat comparisons as directional participant observations to validate in 2027.',
      'Community-channel recruitment over-indexes toward developers already active in Davao meetups and online groups.',
      'Pay bands are self-reported gross monthly figures and mix full-time, freelance, local, and remote arrangements.',
    ],
  },
}
