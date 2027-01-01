import type { EditionManifest, EditionReleasePayload, ReportSection } from './results-schema'

export const SITE_ORIGIN = 'https://state.webdavao.org'
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/brand/og.png`

const EDITION_SLUG_RE = /^20\d{2}$/

export function isValidEditionSlug(edition: string): boolean {
  return EDITION_SLUG_RE.test(edition)
}

/**
 * Only returns true during local dev when explicitly opted in via
 * VITE_REPORT_PREVIEW=synthetic. Always false in production builds.
 */
export function isSyntheticPreviewEnabled(
  env: { DEV?: boolean; VITE_REPORT_PREVIEW?: string } = import.meta.env,
): boolean {
  return Boolean(env.DEV) && env.VITE_REPORT_PREVIEW === 'synthetic'
}

/** Formats count/asked percentage with 0 or 1 decimal places for honest reporting. */
export function formatSharePercent(count: number | null | undefined, asked: number): string {
  if (count === null || count === undefined || asked <= 0) return '—'
  const pct = (count / asked) * 100
  if (pct > 0 && pct < 1) return '<1%'
  const rounded = Math.round(pct * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`
}

export function formatCountOfAsked(count: number | null | undefined, asked: number): string {
  if (count === null || count === undefined) return 'Withheld'
  return `${count} of ${asked}`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatPublishedDate(iso: string): string {
  if (!iso) return 'Pending'
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return new Intl.DateTimeFormat('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(parsed)
}

export function dataDownloadUrl(
  edition: string,
  version: string,
  fileName: string,
): string {
  return `/data/${encodeURIComponent(edition)}/${encodeURIComponent(version)}/${encodeURIComponent(fileName)}`
}

export function buildCitationText({
  edition,
  reportTitle,
  fieldworkLabel,
  section,
  origin = SITE_ORIGIN,
}: {
  edition: string
  reportTitle: string
  fieldworkLabel: string
  section: ReportSection
  origin?: string
}): string {
  const url = `${origin}/${edition}#${section.id}`
  const basis =
    section.status === 'withheld'
      ? `withheld for small-cell protection (asked n = ${section.asked})`
      : `${section.asked} respondents asked`
  const summary = section.summary.trim().replace(/\s+/g, ' ')
  return `${section.title} — ${summary} (${basis}; fieldwork ${fieldworkLabel}). ${reportTitle}, webDavao. ${url}`
}

function organizationNode() {
  return {
    '@type': 'Organization',
    '@id': `${SITE_ORIGIN}/#organization`,
    name: 'webDavao',
    url: 'https://webdavao.org',
    parentOrganization: {
      '@type': 'Organization',
      name: 'PWA Pilipinas',
      url: 'https://pwapilipinas.org',
    },
  }
}

function dataDownloads(manifest: EditionManifest, version: string) {
  return manifest.files
    .filter((file) => ['CSV', 'JSON', 'Markdown'].includes(file.format))
    .map((file) => ({
      '@type': 'DataDownload',
      name: file.name,
      description: file.description,
      encodingFormat:
        file.format === 'CSV'
          ? 'text/csv'
          : file.format === 'JSON'
            ? 'application/json'
            : 'text/markdown',
      contentUrl: `${SITE_ORIGIN}${file.url ?? dataDownloadUrl(manifest.edition, version, file.name)}`,
      contentSize: `${file.sizeBytes} B`,
    }))
}

function datasetNode(manifest: EditionManifest, version: string) {
  const dataUrl = `${SITE_ORIGIN}/${manifest.edition}/data`
  return {
    '@type': 'Dataset',
    '@id': `${dataUrl}#dataset`,
    name: `${manifest.title} — Open Aggregate Data (${version})`,
    description: `Anonymised one-way aggregate counts, codebook, and disclosure documentation for ${manifest.title}. Minimum cell size k = ${manifest.kThreshold} with complementary suppression. No individual-level records are published.`,
    url: dataUrl,
    version,
    license: manifest.license.url,
    isAccessibleForFree: true,
    creator: { '@id': `${SITE_ORIGIN}/#organization` },
    publisher: { '@id': `${SITE_ORIGIN}/#organization` },
    datePublished: manifest.publishedAt,
    temporalCoverage:
      manifest.fieldworkStart && manifest.fieldworkEnd
        ? `${manifest.fieldworkStart}/${manifest.fieldworkEnd}`
        : manifest.fieldworkLabel,
    spatialCoverage: {
      '@type': 'Place',
      name: 'Davao City and Davao Region, Philippines',
    },
    keywords: [
      'Davao',
      'web development',
      'developer survey',
      'Philippines',
      'open aggregate data',
      'webDavao',
    ],
    distribution: dataDownloads(manifest, version),
  }
}

export function buildReportJsonLd(
  payload: EditionReleasePayload,
  canonicalUrl?: string,
): Record<string, unknown> {
  const { edition, latestVersion, manifest, report } = payload
  const version = manifest.version || latestVersion
  const url = canonicalUrl ?? `${SITE_ORIGIN}/${edition}`

  return {
    '@context': 'https://schema.org',
    '@graph': [
      organizationNode(),
      {
        '@type': 'Report',
        '@id': `${url}#report`,
        name: report.title,
        headline: report.title,
        description: report.subtitle,
        url,
        inLanguage: 'en',
        datePublished: report.publishedAt || manifest.publishedAt,
        version,
        license: manifest.license.url,
        isAccessibleForFree: true,
        author: { '@id': `${SITE_ORIGIN}/#organization` },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
        image: DEFAULT_OG_IMAGE,
        about: {
          '@type': 'Place',
          name: 'Davao City and Davao Region, Philippines',
        },
        hasPart: { '@id': `${SITE_ORIGIN}/${edition}/data#dataset` },
      },
      datasetNode(manifest, version),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'State of Davao Web',
            item: `${SITE_ORIGIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Editions',
            item: `${SITE_ORIGIN}/editions`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: `${edition} Report`,
            item: `${SITE_ORIGIN}/${edition}`,
          },
        ],
      },
    ],
  }
}

export function buildDatasetJsonLd(payload: EditionReleasePayload): Record<string, unknown> {
  const { edition, latestVersion, manifest } = payload
  const version = manifest.version || latestVersion

  return {
    '@context': 'https://schema.org',
    '@graph': [
      organizationNode(),
      datasetNode(manifest, version),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'State of Davao Web',
            item: `${SITE_ORIGIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Editions',
            item: `${SITE_ORIGIN}/editions`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: `${edition} Report`,
            item: `${SITE_ORIGIN}/${edition}`,
          },
          {
            '@type': 'ListItem',
            position: 4,
            name: 'Open Data',
            item: `${SITE_ORIGIN}/${edition}/data`,
          },
        ],
      },
    ],
  }
}
