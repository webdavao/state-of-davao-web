import { ClientResponseError } from 'pocketbase'

import { pb } from './pocketbase'
import type {
  EditionManifest,
  EditionReleasePayload,
  EditionReleaseSummary,
  EditionReport,
  NotifyPayload,
  NotifyResult,
  ReportChapter,
  ReportFileEntry,
  ReportSection,
  ReportTheme,
} from './results-schema'

function inferFormat(name: string, contentType?: string): string {
  if (contentType?.includes('csv') || name.endsWith('.csv')) return 'CSV'
  if (contentType?.includes('json') || name.endsWith('.json')) return 'JSON'
  if (contentType?.includes('markdown') || name.endsWith('.md')) return 'Markdown'
  return 'File'
}

const FILE_DESCRIPTIONS: Record<string, string> = {
  'aggregates.csv': 'One-way aggregate counts with small-cell suppression flags.',
  'codebook.json': 'Question keys, option labels, and schema revision cohort mappings.',
  'report.json': 'Structured edition report backing the web publication.',
  'report.md': 'Plain Markdown edition of the published report for archival reading.',
  'methodology.md': 'Fieldwork timeline, opt-in framing, and cohort documentation.',
  'disclosure.md': 'Small-cell suppression rules, residual risk review, and privacy audit.',
  'README.md': 'Overview and usage notes for the aggregate release bundle.',
  'manifest.json': 'Machine-readable bundle metadata, schema hashes, and file checksums.',
}

/**
 * Normalizes bundles produced by `tools/release.mjs` (`bytes`, `contentType`,
 * `fieldworkWindow`, `disclosure.k`, `reproducibility`, `chapter.intro`,
 * `chapter.themes`, `communityActions`, `report.k`) into the UI schema while
 * passing already-normalized payloads through untouched.
 */
export function normalizeEditionRelease(raw: EditionReleasePayload): EditionReleasePayload {
  const rawManifest = raw.manifest as unknown as Record<string, unknown>
  const rawReport = raw.report as unknown as Record<string, unknown>
  const fieldworkWindow = rawManifest.fieldworkWindow as
    | { start?: string; end?: string; label?: string }
    | undefined
  const sample = rawManifest.sample as { verifiedResponses?: number } | undefined
  const disclosure = rawManifest.disclosure as
    | { k?: number; openTextPolicy?: string; aggregateOnly?: boolean }
    | undefined
  const repro = rawManifest.reproducibility as
    | {
        exportCommit?: string
        seed?: string | number
        schemaHashes?: Array<string | { hash?: string; label?: string; responses?: number; window?: string; notes?: string }>
      }
    | undefined

  const kThreshold = Number(
    rawManifest.kThreshold ?? disclosure?.k ?? rawReport.kThreshold ?? rawReport.k ?? 5,
  )
  const verifiedResponses = Number(
    rawManifest.verifiedResponses ?? sample?.verifiedResponses ?? rawReport.verifiedResponses ?? 0,
  )
  const fieldworkLabel = String(
    rawManifest.fieldworkLabel ?? fieldworkWindow?.label ?? rawReport.fieldworkLabel ?? '',
  )

  const rawFiles = Array.isArray(rawManifest.files)
    ? (rawManifest.files as Array<Record<string, unknown>>)
    : []
  const files: ReportFileEntry[] = rawFiles.map((f) => {
    const name = String(f.name ?? '')
    const contentType = typeof f.contentType === 'string' ? f.contentType : undefined
    return {
      name,
      url: typeof f.url === 'string' ? f.url : undefined,
      description:
        typeof f.description === 'string' && f.description
          ? f.description
          : FILE_DESCRIPTIONS[name] ?? 'Published release artifact.',
      format:
        typeof f.format === 'string' && f.format ? f.format : inferFormat(name, contentType),
      sizeBytes: Number(f.sizeBytes ?? f.bytes ?? 0),
      sha256: String(f.sha256 ?? ''),
    }
  })

  const schemaCohorts = Array.isArray(rawManifest.schemaCohorts)
    ? (rawManifest.schemaCohorts as EditionManifest['schemaCohorts'])
    : Array.isArray(repro?.schemaHashes)
      ? repro.schemaHashes.map((entry, idx) =>
          typeof entry === 'string'
            ? {
                label: `Instrument revision ${idx + 1}`,
                schemaHash: entry,
                fieldworkWindow: fieldworkLabel,
                responses: 0,
              }
            : {
                label: entry.label ?? `Instrument revision ${idx + 1}`,
                schemaHash: entry.hash ?? '',
                fieldworkWindow: entry.window ?? fieldworkLabel,
                responses: Number(entry.responses ?? 0),
                notes: entry.notes,
              },
        )
      : undefined

  const manifest: EditionManifest = {
    ...(raw.manifest as EditionManifest),
    edition: raw.manifest.edition ?? raw.edition,
    version: raw.manifest.version ?? raw.latestVersion,
    fieldworkLabel,
    fieldworkStart: String(rawManifest.fieldworkStart ?? fieldworkWindow?.start ?? ''),
    fieldworkEnd: String(rawManifest.fieldworkEnd ?? fieldworkWindow?.end ?? ''),
    verifiedResponses,
    kThreshold,
    recordLevelPublished: Boolean(rawManifest.recordLevelPublished ?? false),
    exportCommit:
      raw.manifest.exportCommit ?? (repro?.exportCommit ? String(repro.exportCommit) : undefined),
    shuffleSeed:
      raw.manifest.shuffleSeed ?? (repro?.seed !== undefined ? String(repro.seed) : undefined),
    schemaCohorts,
    files,
    changelog: Array.isArray(rawManifest.changelog)
      ? (rawManifest.changelog as EditionManifest['changelog'])
      : [],
  }

  const rawChapters = Array.isArray(rawReport.chapters)
    ? (rawReport.chapters as Array<Record<string, unknown>>)
    : []
  const chapters: ReportChapter[] = rawChapters.map((ch) => {
    const rawSections = Array.isArray(ch.sections)
      ? (ch.sections as Array<Record<string, unknown>>)
      : []
    const sections: ReportSection[] = rawSections.map((sec) => {
      const pres = sec.presentation
      const questionType = typeof sec.questionType === 'string' ? sec.questionType : undefined
      return {
        ...(sec as unknown as ReportSection),
        multipleChoice:
          sec.multipleChoice !== undefined
            ? Boolean(sec.multipleChoice)
            : questionType === 'multi_choice',
        presentation:
          pres === 'table_only' || pres === 'themes' || pres === 'bars_and_table'
            ? pres
            : 'bars_and_table',
        footnote:
          typeof sec.footnote === 'string'
            ? sec.footnote
            : typeof sec.suppressedNote === 'string' && sec.suppressedNote
              ? sec.suppressedNote
              : undefined,
      }
    })

    const chThemes = Array.isArray(ch.themes) ? (ch.themes as ReportTheme[]) : []
    if (chThemes.length > 0 && !sections.some((s) => s.presentation === 'themes')) {
      sections.push({
        id: `${String(ch.id ?? 'chapter')}-themes`,
        title: 'Synthesized open-text themes',
        summary:
          'Open-ended answers are read privately and summarized as broad non-attributable themes without verbatim quotes.',
        status: 'published',
        presentation: 'themes',
        asked: verifiedResponses,
        themes: chThemes,
      })
    }

    return {
      id: String(ch.id ?? ''),
      title: String(ch.title ?? ''),
      lead: String(ch.lead ?? ch.intro ?? ''),
      sections,
    }
  })

  const rawMeth = rawReport.methodology as { summary?: string } | undefined
  const methodologySummary = Array.isArray(rawReport.methodologySummary)
    ? (rawReport.methodologySummary as string[])
    : rawMeth?.summary
      ? [rawMeth.summary]
      : []

  const disclosureSummary = Array.isArray(rawReport.disclosureSummary)
    ? (rawReport.disclosureSummary as string[])
    : disclosure?.openTextPolicy
      ? [
          `Minimum group size k = ${kThreshold} with complementary suppression applied to every published table.`,
          disclosure.openTextPolicy,
        ]
      : []

  const rawActions = rawReport.communityActions as
    | Array<{ title: string; timeline?: string; detail?: string; summary?: string }>
    | undefined
  const commitments = Array.isArray(rawReport.commitments)
    ? (rawReport.commitments as EditionReport['commitments'])
    : Array.isArray(rawActions)
      ? rawActions.map((a) => ({
          title: a.title,
          timeline: a.timeline ?? 'Planned',
          detail: a.detail ?? a.summary ?? '',
        }))
      : []

  const rawTakeaways = Array.isArray(rawReport.takeaways) ? rawReport.takeaways : []
  const takeaways: EditionReport['takeaways'] = rawTakeaways.map((item, idx) => {
    if (typeof item === 'string') {
      return {
        id: `takeaway-${idx + 1}`,
        finding: item,
        basis: '',
        action: '',
      }
    }
    const rec = item as Record<string, unknown>
    return {
      id: typeof rec.id === 'string' && rec.id ? rec.id : `takeaway-${idx + 1}`,
      finding: String(rec.finding ?? rec.title ?? ''),
      basis: String(rec.basis ?? rec.summary ?? rec.text ?? ''),
      action: String(rec.action ?? ''),
      sectionId: typeof rec.sectionId === 'string' ? rec.sectionId : undefined,
    }
  })

  const report: EditionReport = {
    ...(raw.report as EditionReport),
    edition: raw.report.edition ?? raw.edition,
    version: raw.report.version ?? manifest.version,
    fieldworkLabel,
    verifiedResponses,
    kThreshold,
    optInCaveat: String(rawReport.optInCaveat ?? rawReport.caveatBanner ?? ''),
    takeaways,
    commitments,
    chapters,
    methodologySummary,
    disclosureSummary,
    limitations: Array.isArray(rawReport.limitations) ? (rawReport.limitations as string[]) : [],
  }

  return {
    edition: raw.edition,
    latestVersion: raw.latestVersion,
    versions: raw.versions,
    manifest,
    report,
  }
}

export class NotifySubmitError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string>

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'NotifySubmitError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export async function fetchResultsEditions(): Promise<EditionReleaseSummary[]> {
  const res = await pb.send<{ editions: EditionReleaseSummary[] }>('/api/results/editions', {
    method: 'GET',
    requestKey: null,
  })
  return Array.isArray(res?.editions) ? res.editions : []
}

export async function fetchEditionRelease(
  edition: string,
  version?: string,
): Promise<EditionReleasePayload> {
  const query = version ? `?version=${encodeURIComponent(version)}` : ''
  const raw = await pb.send<EditionReleasePayload>(
    `/api/results/${encodeURIComponent(edition)}${query}`,
    {
      method: 'GET',
      requestKey: null,
    },
  )
  return normalizeEditionRelease(raw)
}

export async function submitNotifySignup(payload: NotifyPayload): Promise<NotifyResult> {
  try {
    return await pb.send<NotifyResult>('/api/survey/notify', {
      method: 'POST',
      body: payload,
    })
  } catch (error) {
    if (error instanceof ClientResponseError) {
      const data = (error.response as { data?: unknown } | undefined)?.data
      const fieldErrors: Record<string, string> = {}
      if (data && typeof data === 'object') {
        for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
          if (value && typeof value === 'object' && 'message' in value) {
            fieldErrors[key] = String((value as { message: unknown }).message)
          }
        }
      }
      throw new NotifySubmitError(
        error.response?.message || 'Could not save your email right now. Please try again.',
        error.status,
        fieldErrors,
      )
    }
    throw error
  }
}
