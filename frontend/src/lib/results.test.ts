import { describe, expect, it } from 'vitest'

import { normalizeEditionRelease } from './results-api'
import { SYNTHETIC_DEMO_RELEASE } from './results-demo'
import {
  buildCitationText,
  buildDatasetJsonLd,
  buildReportJsonLd,
  formatBytes,
  formatCountOfAsked,
  formatSharePercent,
  isSyntheticPreviewEnabled,
  isValidEditionSlug,
} from './structured-data'

describe('isValidEditionSlug', () => {
  it('accepts four-digit 20xx years only', () => {
    expect(isValidEditionSlug('2026')).toBe(true)
    expect(isValidEditionSlug('2027')).toBe(true)
    expect(isValidEditionSlug('1999')).toBe(false)
    expect(isValidEditionSlug('2026a')).toBe(false)
    expect(isValidEditionSlug('does-not-exist')).toBe(false)
    expect(isValidEditionSlug('survey')).toBe(false)
  })
})

describe('isSyntheticPreviewEnabled', () => {
  it('stays strictly false in production even if the env flag is set', () => {
    expect(isSyntheticPreviewEnabled({ DEV: false, VITE_REPORT_PREVIEW: 'synthetic' })).toBe(false)
    expect(isSyntheticPreviewEnabled({ DEV: true, VITE_REPORT_PREVIEW: '' })).toBe(false)
    expect(isSyntheticPreviewEnabled({ DEV: true, VITE_REPORT_PREVIEW: 'synthetic' })).toBe(true)
  })
})

describe('formatting helpers', () => {
  it('formats shares honestly relative to asked', () => {
    expect(formatSharePercent(24, 48)).toBe('50%')
    expect(formatSharePercent(1, 200)).toBe('<1%')
    expect(formatSharePercent(11, 48)).toBe('22.9%')
    expect(formatSharePercent(null, 48)).toBe('—')
    expect(formatSharePercent(10, 0)).toBe('—')
  })

  it('formats count of asked and withheld counts', () => {
    expect(formatCountOfAsked(29, 46)).toBe('29 of 46')
    expect(formatCountOfAsked(null, 46)).toBe('Withheld')
  })

  it('formats file sizes cleanly', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(9840)).toBe('9.6 KB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB')
  })
})

describe('buildCitationText', () => {
  it('includes permanent anchor, denominator, fieldwork label, and webDavao attribution', () => {
    const section = SYNTHETIC_DEMO_RELEASE.report.chapters[1].sections[0]
    const citation = buildCitationText({
      edition: '2026',
      reportTitle: 'State of Davao Web 2026',
      fieldworkLabel: 'August 2026 – January 2027',
      section,
    })

    expect(citation).toContain('Primary role in web work')
    expect(citation).toContain('48 respondents asked')
    expect(citation).toContain('August 2026 – January 2027')
    expect(citation).toContain('https://state.webdavao.org/2026#primary-role')
  })

  it('labels withheld sections honestly in citations', () => {
    const withheld = SYNTHETIC_DEMO_RELEASE.report.chapters[3].sections[2]
    const citation = buildCitationText({
      edition: '2026',
      reportTitle: 'State of Davao Web 2026',
      fieldworkLabel: 'August 2026 – January 2027',
      section: withheld,
    })
    expect(citation).toContain('withheld for small-cell protection (asked n = 7)')
  })
})

describe('JSON-LD builders', () => {
  it('builds a valid Report + Dataset + Organization + BreadcrumbList @graph', () => {
    const jsonLd = buildReportJsonLd(SYNTHETIC_DEMO_RELEASE) as {
      '@context': string
      '@graph': Array<Record<string, unknown>>
    }

    expect(jsonLd['@context']).toBe('https://schema.org')
    const types = jsonLd['@graph'].map((node) => node['@type'])
    expect(types).toEqual(['Organization', 'Report', 'Dataset', 'BreadcrumbList'])

    const dataset = jsonLd['@graph'].find((n) => n['@type'] === 'Dataset') as Record<string, unknown>
    expect(dataset.license).toBe('https://creativecommons.org/licenses/by/4.0/')
    const distributions = dataset.distribution as Array<Record<string, unknown>>
    expect(distributions.length).toBeGreaterThanOrEqual(4)
    expect(distributions.some((d) => d.encodingFormat === 'text/csv')).toBe(true)
    expect(distributions.some((d) => d.encodingFormat === 'application/json')).toBe(true)
  })

  it('builds dataset JSON-LD for the data page', () => {
    const jsonLd = buildDatasetJsonLd(SYNTHETIC_DEMO_RELEASE) as {
      '@graph': Array<Record<string, unknown>>
    }
    const types = jsonLd['@graph'].map((node) => node['@type'])
    expect(types).toEqual(['Organization', 'Dataset', 'BreadcrumbList'])
  })
})

describe('normalizeEditionRelease', () => {
  it('adapts tools/release.mjs manifest.json and report.json bundles cleanly', () => {
    const raw = {
      edition: '2026',
      latestVersion: 'v1',
      versions: ['v1'],
      manifest: {
        edition: '2026',
        version: 'v1',
        title: 'State of Davao Web 2026',
        publishedAt: '2027-01-20',
        fieldworkWindow: {
          start: '2026-08-15',
          end: '2027-01-15',
          label: 'August 2026 – January 2027',
        },
        license: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
        sample: { verifiedResponses: 48 },
        disclosure: { k: 5, aggregateOnly: true, openTextPolicy: 'No verbatim quotes.' },
        reproducibility: { exportCommit: 'abc1234', seed: 42, schemaHashes: ['hash1'] },
        files: [
          {
            name: 'aggregates.csv',
            sha256: 'deadbeef',
            bytes: 2048,
            contentType: 'text/csv; charset=utf-8',
          },
        ],
        changelog: [{ version: 'v1', date: '2027-01-20', summary: 'Initial release.' }],
      },
      report: {
        edition: '2026',
        version: 'v1',
        isSyntheticDemo: false,
        title: 'State of Davao Web 2026',
        subtitle: 'Inaugural community report.',
        publishedAt: '2027-01-20',
        fieldworkLabel: 'August 2026 – January 2027',
        verifiedResponses: 48,
        k: 5,
        caveatBanner: 'Opt-in participant observations.',
        takeaways: [{ title: 'Frontend leads', summary: 'Largest responding group.' }],
        communityActions: [{ title: 'Mentorship pilot', timeline: 'Q2 2027', summary: 'Pair mentors.' }],
        methodology: { summary: 'Opt-in survey.', file: 'methodology.md' },
        chapters: [
          {
            id: 'community',
            title: 'Community',
            intro: 'Local events and mentorship.',
            sections: [
              {
                id: 'sec-1',
                title: 'Barriers',
                summary: 'Timing mattered most.',
                status: 'withheld',
                presentation: 'withheld',
                asked: 6,
                questionType: 'multi_choice',
                suppressedNote: 'Suppressed below k.',
                items: [],
              },
            ],
            themes: [{ id: 't1', title: 'Schedule', summary: 'Weekend options requested.' }],
          },
        ],
      },
    } as unknown as Parameters<typeof normalizeEditionRelease>[0]

    const normalized = normalizeEditionRelease(raw)
    expect(normalized.manifest.kThreshold).toBe(5)
    expect(normalized.manifest.verifiedResponses).toBe(48)
    expect(normalized.manifest.fieldworkLabel).toBe('August 2026 – January 2027')
    expect(normalized.manifest.exportCommit).toBe('abc1234')
    expect(normalized.manifest.shuffleSeed).toBe('42')
    expect(normalized.manifest.files[0].format).toBe('CSV')
    expect(normalized.manifest.files[0].sizeBytes).toBe(2048)
    expect(normalized.report.optInCaveat).toBe('Opt-in participant observations.')
    expect(normalized.report.takeaways[0]).toEqual({
      id: 'takeaway-1',
      finding: 'Frontend leads',
      basis: 'Largest responding group.',
      action: '',
      sectionId: undefined,
    })
    expect(normalized.report.commitments[0].detail).toBe('Pair mentors.')
    expect(normalized.report.chapters[0].lead).toBe('Local events and mentorship.')
    expect(normalized.report.chapters[0].sections[0].presentation).toBe('bars_and_table')
    expect(normalized.report.chapters[0].sections[0].multipleChoice).toBe(true)
    expect(normalized.report.chapters[0].sections[1].presentation).toBe('themes')
  })
})

describe('synthetic demo fixture invariants', () => {
  it('marks itself as synthetic demo and never publishes cells below k = 5', () => {
    expect(SYNTHETIC_DEMO_RELEASE.report.isSyntheticDemo).toBe(true)
    expect(SYNTHETIC_DEMO_RELEASE.manifest.isSyntheticDemo).toBe(true)
    expect(SYNTHETIC_DEMO_RELEASE.manifest.recordLevelPublished).toBe(false)

    const k = SYNTHETIC_DEMO_RELEASE.report.kThreshold
    for (const chapter of SYNTHETIC_DEMO_RELEASE.report.chapters) {
      for (const section of chapter.sections) {
        const items = section.items ?? []
        const suppressedCount = items.filter((item) => item.suppressed || item.count === null).length
        expect(suppressedCount === 0 || suppressedCount >= 2).toBe(true)
        for (const item of items) {
          if (item.count !== null) {
            expect(item.count).toBeGreaterThanOrEqual(k)
          }
        }
      }
    }
  })
})
