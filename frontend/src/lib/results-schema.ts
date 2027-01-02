// Canonical pre-normalized types for published State of Davao Web edition
// reports and manifests. Matches the Go backend API contract and
// tools/lib/release.mjs output 1-to-1 with zero client-side normalization.

export interface EditionLicense {
  name: string
  url: string
}

export interface EditionReleaseSummary {
  edition: string
  title: string
  latestVersion: string
  versions: string[]
  publishedAt: string
  fieldworkLabel: string
  verifiedResponses: number
  hasFrozenSite?: boolean
  license: EditionLicense
}

export interface ReportFileEntry {
  name: string
  /** Optional relative or absolute URL; defaults to /data/{edition}/{version}/{name}. */
  url?: string
  description: string
  format: string
  contentType?: string
  sizeBytes: number
  sha256: string
}

export interface SchemaCohort {
  label: string
  schemaHash: string
  fieldworkWindow: string
  responses: number
  notes?: string
}

export interface ChangelogEntry {
  version: string
  date: string
  summary: string
  errata?: string[]
}

export interface EditionManifest {
  edition: string
  version: string
  title: string
  publishedAt: string
  fieldworkLabel: string
  fieldworkStart: string
  fieldworkEnd: string
  verifiedResponses: number
  excludedCount?: number
  excludedNote?: string
  recruitment?: string
  kThreshold: number
  aggregateRows?: number
  suppressedCells?: number
  recordLevelPublished: boolean
  openTextPolicy?: string
  license: EditionLicense
  exportCommit?: string
  shuffleSeed?: string
  schemaCohorts?: SchemaCohort[]
  files: ReportFileEntry[]
  changelog: ChangelogEntry[]
  /** Strictly true only in local dev / Storybook / test synthetic fixtures. */
  isSyntheticDemo?: boolean
}

export type ReportSectionStatus = 'published' | 'coarsened' | 'withheld'
export type ReportPresentation = 'bars_and_table' | 'table_only' | 'themes'

export interface ReportItem {
  key: string
  label: string
  /** Null when suppressed below k or via complementary suppression. */
  count: number | null
  /** Precomputed share of `asked` (0..100). Null when suppressed. */
  sharePct: number | null
  /** Precomputed bar width percentage (0..100). Zero when suppressed. */
  barWidthPct: number
  suppressed: boolean
  note?: string
}

export interface ReportTheme {
  id: string
  title: string
  summary: string
  /** Optional approximate mention indicator, never raw counts below k. */
  signalLabel?: string
  actionTakeaway?: string
}

export interface ReportSection {
  id: string
  questionKey?: string
  row?: string
  cohort?: string
  level?: 'collected' | 'coarse'
  title: string
  summary: string
  status: ReportSectionStatus
  presentation?: ReportPresentation
  multipleChoice?: boolean
  /** Number of respondents who were asked and answered (or were eligible) for this item. */
  asked: number
  /** Respondents on an earlier schema revision who were not shown this question. */
  notAsked?: number
  /** Explicit note for mid-field schema edits or subset gating. */
  cohortNote?: string
  /** Explains coarsened bands or merged categories. */
  coarsenedNote?: string
  /** Explains why a section was withheld when status === 'withheld'. */
  withheldReason?: string
  /** Footnote under the visualization / table. */
  footnote?: string
  /** Structured aggregate rows. Empty when status === 'withheld'. */
  items?: ReportItem[]
  /** Synthesized non-attributable themes for open-text sections. */
  themes?: ReportTheme[]
}

export interface ReportTakeaway {
  id: string
  finding: string
  basis: string
  action: string
  /** Optional anchor id inside the report to jump directly to evidence. */
  sectionId?: string
}

export interface ReportChapter {
  id: string
  title: string
  lead: string
  sections: ReportSection[]
}

export interface ReportEditorsNote {
  title?: string
  paragraphs: string[]
  signatureName?: string
  signatureRole?: string
  contactEmail?: string
}

export interface EditionReport {
  edition: string
  version: string
  title: string
  subtitle: string
  publishedAt: string
  fieldworkLabel: string
  verifiedResponses: number
  kThreshold: number
  license?: EditionLicense
  optInCaveat: string
  editorsNote?: ReportEditorsNote
  takeaways: ReportTakeaway[]
  commitments: Array<{
    title: string
    timeline: string
    detail: string
  }>
  chapters: ReportChapter[]
  methodologySummary: string[]
  disclosureSummary: string[]
  limitations: string[]
  isSyntheticDemo?: boolean
}

export interface EditionReleasePayload {
  edition: string
  latestVersion: string
  versions: string[]
  manifest: EditionManifest
  report: EditionReport
}

export interface NotifyPayload {
  email: string
  edition: string
  hp?: string
}

export interface NotifyResult {
  ok: true
  edition: string
}
