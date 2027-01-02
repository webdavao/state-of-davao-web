import type { EditionReleasePayload, EditionReleaseSummary } from './results-schema'

/**
 * STRICTLY FICTIONAL SYNTHETIC DEMO FIXTURE (n = 12).
 *
 * Used exclusively in Storybook stories, unit tests, and local QA previews.
 * Every count, band, checksum, and theme below is invented placeholder data,
 * never real 2026 survey results.
 */
const DEMO_SMALL_LICENSE = {
  name: 'CC BY 4.0',
  url: 'https://creativecommons.org/licenses/by/4.0/',
} as const

export const SYNTHETIC_DEMO_SMALL_SUMMARY: EditionReleaseSummary = {
  edition: '2026',
  title: 'State of Davao Web 2026',
  latestVersion: 'v1',
  versions: ['v1'],
  publishedAt: '2027-01-20T08:00:00Z',
  fieldworkLabel: 'August 2026 to January 2027',
  verifiedResponses: 12,
  license: DEMO_SMALL_LICENSE,
}

export const SYNTHETIC_DEMO_SMALL_RELEASE: EditionReleasePayload = {
  edition: '2026',
  latestVersion: 'v1',
  versions: ['v1'],
  manifest: {
    edition: '2026',
    version: 'v1',
    title: 'State of Davao Web 2026',
    publishedAt: '2027-01-20T08:00:00Z',
    fieldworkLabel: 'August 2026 to January 2027',
    fieldworkStart: '2026-08-15',
    fieldworkEnd: '2027-01-15',
    verifiedResponses: 12,
    kThreshold: 5,
    suppressedCells: 10,
    aggregateRows: 24,
    recordLevelPublished: false,
    license: DEMO_SMALL_LICENSE,
    exportCommit: 'smalldemo000',
    shuffleSeed: 'synthetic-small-preview-seed',
    isSyntheticDemo: true,
    schemaCohorts: [
      {
        label: 'Synthetic founding cohort',
        schemaHash: 'smalldemo0000000000000000000000000000000000000000000000000000001',
        fieldworkWindow: 'Aug 15, 2026 to Jan 15, 2027',
        responses: 12,
        notes: 'Fictional 12-response placeholder cohort for small-n pip charts and withheld ledger QA.',
      },
    ],
    files: [
      {
        name: 'aggregates.csv',
        description: 'Placeholder one-way aggregate counts with k = 5 small-cell suppression.',
        format: 'CSV',
        sizeBytes: 3420,
        sha256: 'aaaa00000000000000000000000000000000000000000000000000000000demo',
      },
      {
        name: 'codebook.json',
        description: 'Placeholder question keys and option labels.',
        format: 'JSON',
        sizeBytes: 12180,
        sha256: 'bbbb00000000000000000000000000000000000000000000000000000000demo',
      },
      {
        name: 'report.md',
        description: 'Placeholder Markdown edition of the small-n preview report.',
        format: 'Markdown',
        sizeBytes: 8640,
        sha256: 'cccc00000000000000000000000000000000000000000000000000000000demo',
      },
      {
        name: 'manifest.json',
        description: 'Placeholder manifest metadata and checksums.',
        format: 'JSON',
        sizeBytes: 2140,
        sha256: 'dddd00000000000000000000000000000000000000000000000000000000demo',
      },
    ],
    changelog: [
      {
        version: 'v1',
        date: '2027-01-20',
        summary: 'Fictional small-cohort (n = 12) fixture added for Storybook and layout verification.',
      },
    ],
  },
  report: {
    edition: '2026',
    version: 'v1',
    title: 'State of Davao Web 2026',
    subtitle: "Davao's web scene, in its own numbers. Year one.",
    publishedAt: '2027-01-20T08:00:00Z',
    fieldworkLabel: 'August 2026 to January 2027',
    verifiedResponses: 12,
    kThreshold: 5,
    license: DEMO_SMALL_LICENSE,
    isSyntheticDemo: true,
    optInCaveat:
      'Synthetic preview fixture with 12 fictional responses. Use this dataset only to test small-n pip charts, withheld ledgers, and layout spacing.',
    editorsNote: {
      title: "Editor's note",
      paragraphs: [
        'This synthetic preview simulates a twelve-response founding cohort for Storybook and layout checks. Every number and theme in this file is fictional placeholder data.',
        'In the real 2026 issue, this space tells readers how many verified responses arrived and how recruitment worked. A small first year cannot stand in for every web developer in Davao, so each chart describes only the people who answered that question.',
        'Our disclosure rule keeps every published row at k = 5 or higher, with complementary suppression where subtraction would reveal a smaller group. Questions that fall below that floor appear together in the withheld ledger below.',
        'Thanks for testing this preview before fieldwork wraps up.',
      ],
      signatureName: 'Ned',
      signatureRole: 'Community Lead, webDavao',
      contactEmail: 'hello@webdavao.org',
    },
    takeaways: [
      {
        id: 'sample-mentorship',
        finding: 'Peer review circles topped community requests in this fictional preview.',
        basis: '8 of 12 synthetic responses asked picked structured mentorship or code review.',
        action: 'Test how longer takeaway prose wraps beside a real section anchor link.',
        sectionId: 'community-needs',
      },
      {
        id: 'sample-timing',
        finding: 'Shift overlaps led the sample event barrier question.',
        basis: '7 of 11 synthetic responses asked cited schedule conflicts.',
        action: 'Plan alternating weekend and evening meetup slots when real data arrives.',
        sectionId: 'event-barriers',
      },
      {
        id: 'sample-stack',
        finding: 'JavaScript and TypeScript cleared the disclosure floor in this small cohort.',
        basis: '10 of 12 selected JavaScript and 9 of 12 selected TypeScript.',
        action: 'Verify pip waffle strips wrap cleanly with 12 square marks per row.',
        sectionId: 'languages',
      },
    ],
    commitments: [
      {
        title: 'Run a small review pilot',
        timeline: 'Q2 2027',
        detail:
          'Placeholder commitment showing how webDavao pairs early-career builders with volunteer reviewers for eight weeks.',
      },
      {
        title: 'Rotate meetup time slots',
        timeline: 'Starting March 2027',
        detail:
          'Placeholder commitment covering alternating Saturday afternoon workshops and short weekday sessions.',
      },
      {
        title: 'Freeze the 2027 question list early',
        timeline: 'Before August 2027',
        detail:
          'Placeholder commitment to avoid mid-field form changes so every respondent sees the same questions.',
      },
    ],
    chapters: [
      {
        id: 'key-takeaways',
        title: 'Key takeaways',
        lead: 'The clearest placeholder patterns from these 12 synthetic responses, paired with sample follow-up actions.',
        sections: [],
      },
      {
        id: 'community-and-events',
        title: 'Community and events',
        lead: 'Synthetic multiple-choice responses testing square pip strips at n = 12 and n = 11, alongside uniform withheld rows.',
        sections: [
          {
            id: 'community-needs',
            questionKey: 'community_wants',
            title: 'What members want from local events',
            summary:
              'In this fictional sample, mentorship and hands-on sessions cleared k = 5 while smaller event ideas remain withheld.',
            status: 'published',
            presentation: 'bars_and_table',
            multipleChoice: true,
            asked: 12,
            footnote: 'Synthetic counts for UI preview only.',
            items: [
              { key: 'mentorship', label: 'Mentorship and code reviews', count: 8, sharePct: 66.7, barWidthPct: 100, suppressed: false },
              { key: 'workshops', label: 'Hands-on build workshops', count: 6, sharePct: 50, barWidthPct: 75, suppressed: false },
              { key: 'networking', label: 'Casual builder hangouts', count: 5, sharePct: 41.7, barWidthPct: 62.5, suppressed: false },
              { key: 'talks', label: 'Deep-dive architecture talks', count: null, sharePct: null, barWidthPct: 0, suppressed: true },
              { key: 'career', label: 'Resume and portfolio clinics', count: null, sharePct: null, barWidthPct: 0, suppressed: true },
            ],
          },
          {
            id: 'event-barriers',
            questionKey: 'event_barriers',
            title: 'What keeps people away from meetups',
            summary:
              'Eleven synthetic respondents answered this prompt. Two barrier categories cleared k = 5 while the remaining options are withheld.',
            status: 'published',
            presentation: 'bars_and_table',
            multipleChoice: true,
            asked: 11,
            notAsked: 1,
            cohortNote:
              'One synthetic response represents an earlier draft form that did not show this question.',
            footnote: 'Shares divide by the 11 asked.',
            items: [
              { key: 'schedule', label: 'Schedule or shift conflicts', count: 7, sharePct: 63.6, barWidthPct: 100, suppressed: false },
              { key: 'visibility', label: 'Did not hear about dates in time', count: 5, sharePct: 45.5, barWidthPct: 71.4, suppressed: false },
              { key: 'commute', label: 'Traffic or venue distance', count: null, sharePct: null, barWidthPct: 0, suppressed: true },
              { key: 'topics', label: 'Topics felt outside current work', count: null, sharePct: null, barWidthPct: 0, suppressed: true },
            ],
          },
          {
            id: 'hiring-plans',
            questionKey: 'hiring_plans_2027',
            title: 'Local team hiring plans for 2027',
            summary:
              'Withheld in this synthetic preview because too few fictional respondents reached the hiring-lead branch.',
            status: 'withheld',
            presentation: 'table_only',
            asked: 6,
            withheldReason:
              'Splitting 6 synthetic answers across hiring options yields cells below k = 5, so the full breakdown is held back.',
            items: [],
          },
        ],
      },
      {
        id: 'stack-and-tools',
        title: 'Stack and tools',
        lead: 'Small-n pip strips for core web languages, a withheld hosting breakdown, and aggregate open-text themes with zero verbatim quotes.',
        sections: [
          {
            id: 'languages',
            questionKey: 'languages',
            title: 'Languages used regularly',
            summary:
              'Four languages clear the k = 5 threshold in this fictional twelve-response sample, while two less common options stay suppressed.',
            status: 'published',
            presentation: 'bars_and_table',
            multipleChoice: true,
            asked: 12,
            footnote: 'Fictional placeholder numbers only.',
            items: [
              { key: 'js', label: 'JavaScript', count: 10, sharePct: 83.3, barWidthPct: 100, suppressed: false },
              { key: 'ts', label: 'TypeScript', count: 9, sharePct: 75, barWidthPct: 90, suppressed: false },
              { key: 'sql', label: 'SQL', count: 7, sharePct: 58.3, barWidthPct: 70, suppressed: false },
              { key: 'php', label: 'PHP', count: 5, sharePct: 41.7, barWidthPct: 50, suppressed: false },
              { key: 'python', label: 'Python', count: null, sharePct: null, barWidthPct: 0, suppressed: true },
              { key: 'go', label: 'Go', count: null, sharePct: null, barWidthPct: 0, suppressed: true },
            ],
          },
          {
            id: 'hosting-providers',
            questionKey: 'hosting_providers',
            title: 'Primary hosting and cloud providers',
            summary:
              'Withheld in this preview because responses spread thinly across too many providers.',
            status: 'withheld',
            presentation: 'table_only',
            asked: 10,
            withheldReason:
              'Provider counts fell below k = 5 across almost every option, so the entire distribution is withheld to prevent back-calculation.',
            items: [],
          },
          {
            id: 'open-text-themes',
            title: 'Open-text themes',
            summary:
              'Fictional non-attributable summaries showing how open-ended answers render without verbatim quotes.',
            status: 'published',
            presentation: 'themes',
            asked: 8,
            footnote:
              'No verbatim quotes are published so phrasing cannot identify a respondent inside a small community.',
            themes: [
              {
                id: 'theme-sample-reviews',
                title: 'Practical project feedback beats slide decks',
                summary:
                  'Synthetic theme noting that fictional respondents preferred live code walkthroughs over general introductory talks.',
                signalLabel: 'Recurring theme',
                actionTakeaway: 'Center a small pilot around repository reviews.',
              },
              {
                id: 'theme-sample-calendar',
                title: 'Predictable event announcements help shift workers plan',
                summary:
                  'Synthetic theme noting that advance calendar invites reduce last-minute conflicts.',
                signalLabel: 'Moderate theme',
                actionTakeaway: 'Post meetup dates at least a few weeks early.',
              },
            ],
          },
        ],
      },
      {
        id: 'work-and-demographics',
        title: 'Work and demographics',
        lead: 'Coarsened work arrangements alongside sensitive breakdowns that move into the consolidated withheld ledger.',
        sections: [
          {
            id: 'work-arrangement',
            questionKey: 'work_arrangement',
            title: 'Broad work location group',
            summary:
              'Detailed city and country options are collapsed into two broad groups so both rows clear k = 5.',
            status: 'coarsened',
            presentation: 'bars_and_table',
            asked: 12,
            coarsenedNote:
              'Merged finer location choices into two rows to keep every published count at or above k = 5.',
            items: [
              { key: 'remote', label: 'Remote employer or client outside Davao', count: 7, sharePct: 58.3, barWidthPct: 100, suppressed: false },
              { key: 'local', label: 'Davao-based team or local clients', count: 5, sharePct: 41.7, barWidthPct: 71.4, suppressed: false },
            ],
          },
          {
            id: 'salary-bands',
            questionKey: 'monthly_salary_php',
            title: 'Gross monthly pay bands (PHP)',
            summary:
              'Withheld in this synthetic preview because dividing 9 answers into pay brackets exposes small groups.',
            status: 'withheld',
            presentation: 'table_only',
            asked: 9,
            withheldReason:
              'Pay brackets below k = 5 cannot be merged without losing meaning, so the entire section is withheld.',
            items: [],
          },
          {
            id: 'age-and-gender',
            questionKey: 'age_and_gender',
            title: 'Age range and gender',
            summary:
              'Withheld to protect anonymity across demographic slices in a small cohort.',
            status: 'withheld',
            presentation: 'table_only',
            asked: 11,
            withheldReason:
              'Demographic cells fall below k = 5 directly or by subtraction, so no breakdown is published.',
            items: [],
          },
        ],
      },
      {
        id: 'methodology-and-disclosure',
        title: 'Methodology and disclosure',
        lead: 'Synthetic description of how the real publication documents fieldwork, k = 5 suppression, and immutable archive files.',
        sections: [
          {
            id: 'schema-cohorts',
            title: 'Synthetic preview cohort summary',
            summary:
              'All 12 fictional rows belong to one placeholder preview bundle used to verify small-n rendering.',
            status: 'published',
            presentation: 'table_only',
            asked: 12,
            items: [
              {
                key: 'cohort_preview',
                label: 'Synthetic founding cohort (Aug 15, 2026 to Jan 15, 2027)',
                count: 12,
                sharePct: 100,
                barWidthPct: 100,
                suppressed: false,
                note: 'Placeholder metadata only.',
              },
            ],
          },
        ],
      },
    ],
    methodologySummary: [
      'This fixture holds 12 fictional records created only to preview the 2026 Issue layout for small cohorts.',
      'Real releases read verified counts strictly from the frozen CSV and JSON bundle generated after fieldwork closes.',
    ],
    disclosureSummary: [
      'No account, IP address, or timestamp joins survey responses.',
      'Every published count clears k = 5 with complementary suppression so smaller groups stay unrecoverable by subtraction.',
      'Open-text feedback appears only as non-attributable aggregate themes with zero verbatim quotes.',
    ],
    limitations: [
      'Every number in this file is synthetic placeholder data and must never be cited as a real finding.',
      'Real small cohorts carry wide uncertainty and describe only opt-in participants.',
    ],
  },
}
