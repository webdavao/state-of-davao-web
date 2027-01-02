import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

import { AGGREGATE_COLUMNS, auditAggregates, COARSE_LABELS, SKIPPED } from './aggregate.mjs'
import { ensureDir, writeJson, writeText } from './emit.mjs'

export const CC_BY_4 = {
  name: 'CC BY 4.0',
  url: 'https://creativecommons.org/licenses/by/4.0/',
}

const REQUIRED_PUBLIC_FILES = [
  'aggregates.csv',
  'codebook.json',
  'disclosure.md',
  'export-meta.json',
  'README.md',
]

const FORBIDDEN_RELEASE_FILE = /(?:^|\/)(?:.*responses\.csv|.*freetext\.csv)$/i

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/
const PH_PHONE_RE = /(?:\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}/
const BLOCKQUOTE_RE = /(?:^|\n)\s*>\s*\S+/
const RESPONDENT_ID_RE = /\b(?:respondent\s*#?\d+|r\d{5})\b/i
const DISALLOWED_KEY_RE = /^(?:raw_?quotes?|verbatim_?quotes?|freetext|responses)$/i

const CONTENT_TYPES = {
  'aggregates.csv': 'text/csv; charset=utf-8',
  'codebook.json': 'application/json; charset=utf-8',
  'disclosure.md': 'text/markdown; charset=utf-8',
  'methodology.md': 'text/markdown; charset=utf-8',
  'README.md': 'text/markdown; charset=utf-8',
  'report.json': 'application/json; charset=utf-8',
  'report.md': 'text/markdown; charset=utf-8',
}

const FILE_DESCRIPTIONS = {
  'aggregates.csv': 'One-way aggregate counts with small-cell suppression flags.',
  'codebook.json': 'Question keys, option labels, and schema revision cohort mappings.',
  'report.json': 'Structured edition report backing the web publication.',
  'report.md': 'Plain Markdown edition of the published report for archival reading.',
  'methodology.md': 'Fieldwork timeline, opt-in framing, and cohort documentation.',
  'disclosure.md': 'Small-cell suppression rules, residual risk review, and privacy audit.',
  'README.md': 'Overview and usage notes for the aggregate release bundle.',
  'manifest.json': 'Machine-readable bundle metadata, schema hashes, and file checksums.',
}

const DEFAULT_OPEN_TEXT_POLICY =
  'No verbatim open-text responses are published. Open text is reviewed internally for aggregate theme synthesis only.'

function inferFormat(name, contentType = '') {
  if (contentType.includes('csv') || name.endsWith('.csv')) return 'CSV'
  if (contentType.includes('json') || name.endsWith('.json')) return 'JSON'
  if (contentType.includes('markdown') || name.endsWith('.md')) return 'Markdown'
  return 'File'
}

export function computeSharePct(count, asked, suppressed) {
  if (suppressed || count === null || count === undefined || !(asked > 0)) return null
  return Math.round((count / asked) * 1000) / 10
}

export function computeBarWidthPct(count, maxCount, suppressed) {
  if (suppressed || count === null || count === undefined || !(maxCount > 0)) return 0
  return Math.max(2, Math.round((count / maxCount) * 1000) / 10)
}

function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

/** RFC 4180 CSV parser (UTF-8, handles quotes, escaped quotes, newlines). */
export function parseCsv(text) {
  const input = text.startsWith('\uFEFF') ? text.slice(1) : text
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (inQuotes) throw new Error('Malformed CSV: unclosed quoted field')
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  if (rows.length === 0) return { columns: [], rows: [] }

  const [columns, ...body] = rows
  const records = body
    .filter((cells) => !(cells.length === 1 && cells[0] === ''))
    .map((cells) => {
      const obj = {}
      for (let i = 0; i < columns.length; i++) obj[columns[i]] = cells[i] ?? ''
      return obj
    })
  return { columns, rows: records }
}

function aggKey(question, row, cohort, level, value) {
  return JSON.stringify([question, row ?? '', cohort ?? '', level ?? 'collected', value])
}

function indexAggregates(rows) {
  const byCell = new Map()
  const bySlice = new Map()
  for (const r of rows) {
    const q = r.question
    const row = r.row ?? ''
    const cohort = r.cohort ?? ''
    const level = r.level ?? 'collected'
    byCell.set(aggKey(q, row, cohort, level, r.value), r)

    const sliceKey = JSON.stringify([q, row, cohort, level])
    const list = bySlice.get(sliceKey) ?? []
    list.push(r)
    bySlice.set(sliceKey, list)
  }
  return { byCell, bySlice }
}

function scanEditorialObject(value, path = '$', errors = []) {
  if (typeof value === 'string') {
    if (EMAIL_RE.test(value)) {
      errors.push(`editorial ${path}: contains an email address`)
    }
    if (PH_PHONE_RE.test(value)) {
      errors.push(`editorial ${path}: contains a phone number pattern`)
    }
    if (BLOCKQUOTE_RE.test(value)) {
      errors.push(`editorial ${path}: contains a disallowed markdown blockquote`)
    }
    if (RESPONDENT_ID_RE.test(value)) {
      errors.push(`editorial ${path}: contains a respondent identifier reference`)
    }
    return errors
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => scanEditorialObject(item, `${path}[${index}]`, errors))
    return errors
  }

  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (DISALLOWED_KEY_RE.test(key)) {
        errors.push(`editorial ${path}.${key}: disallowed raw quote or response key`)
      }
      scanEditorialObject(child, `${path}.${key}`, errors)
    }
  }
  return errors
}

function validateCitations(citations, aggIndex) {
  const errors = []
  if (citations === undefined) return errors
  if (!Array.isArray(citations)) {
    return ['editorial.citations must be an array']
  }

  for (const [index, citation] of citations.entries()) {
    const label = `citation[${index}] (${citation?.question ?? '?'}/${citation?.value ?? '?'})`
    if (!citation || typeof citation !== 'object') {
      errors.push(`${label}: must be an object`)
      continue
    }
    const q = citation.question
    const row = citation.row ?? ''
    const cohort = citation.cohort ?? ''
    const level = citation.level ?? 'collected'
    const value = citation.value

    if (!q || value === undefined || value === null || value === '') {
      errors.push(`${label}: requires "question" and "value"`)
      continue
    }
    if (!Number.isInteger(citation.expectedCount)) {
      errors.push(`${label}: requires integer "expectedCount"`)
      continue
    }

    const match = aggIndex.byCell.get(aggKey(q, row, cohort, level, String(value)))
    if (!match) {
      errors.push(
        `${label}: no matching row in aggregates.csv (row="${row}", cohort="${cohort}", level="${level}")`,
      )
      continue
    }
    if (match.suppressed === 'true' || match.count === '') {
      errors.push(`${label}: cites a suppressed cell; suppressed counts must never be cited`)
      continue
    }
    if (Number(match.count) !== citation.expectedCount) {
      errors.push(
        `${label}: expectedCount ${citation.expectedCount} does not match aggregates.csv count ${match.count}`,
      )
    }
    if (citation.expectedAsked !== undefined) {
      if (!Number.isInteger(citation.expectedAsked) || Number(match.asked) !== citation.expectedAsked) {
        errors.push(
          `${label}: expectedAsked ${citation.expectedAsked} does not match aggregates.csv asked ${match.asked}`,
        )
      }
    }
  }
  return errors
}

function labelForValue(questionKey, value, codebook, level) {
  if (value === SKIPPED) return 'Skipped'
  if (level === 'coarse' && COARSE_LABELS[value]) return COARSE_LABELS[value]
  const entry = codebook.questions?.[questionKey]
  if (entry?.options?.[value]) return entry.options[value]
  if (entry?.columns?.[value]) return entry.columns[value]
  if (COARSE_LABELS[value]) return COARSE_LABELS[value]
  return value
}

function hasPublishableNonSkipped(rows) {
  return rows.some((r) => r.suppressed === 'false' && r.value !== SKIPPED)
}

function normalizeTakeaways(raw) {
  if (!Array.isArray(raw)) return []
  return raw.map((item, idx) => {
    if (typeof item === 'string') {
      return {
        id: `takeaway-${idx + 1}`,
        finding: item,
        basis: '',
        action: '',
      }
    }
    const out = {
      id: typeof item?.id === 'string' && item.id ? item.id : `takeaway-${idx + 1}`,
      finding: String(item?.finding ?? item?.title ?? ''),
      basis: String(item?.basis ?? item?.summary ?? item?.text ?? ''),
      action: String(item?.action ?? ''),
    }
    if (typeof item?.sectionId === 'string' && item.sectionId) {
      out.sectionId = item.sectionId
    }
    return out
  })
}

function normalizeCommitments(raw) {
  if (!Array.isArray(raw)) return []
  return raw.map((item) => {
    if (typeof item === 'string') {
      return { title: item, timeline: 'Planned', detail: '' }
    }
    return {
      title: String(item?.title ?? item?.label ?? ''),
      timeline: String(item?.timeline ?? 'Planned'),
      detail: String(item?.detail ?? item?.summary ?? item?.description ?? ''),
    }
  })
}

function normalizeThemes(raw, chapterId) {
  if (!Array.isArray(raw)) return []
  return raw.map((item, idx) => {
    if (typeof item === 'string') {
      return {
        id: `${chapterId}-theme-${idx + 1}`,
        title: item,
        summary: '',
      }
    }
    const out = {
      id: typeof item?.id === 'string' && item.id ? item.id : `${chapterId}-theme-${idx + 1}`,
      title: String(item?.title ?? item?.label ?? ''),
      summary: String(item?.summary ?? item?.description ?? ''),
    }
    if (typeof item?.signalLabel === 'string' && item.signalLabel) {
      out.signalLabel = item.signalLabel
    }
    if (typeof item?.actionTakeaway === 'string' && item.actionTakeaway) {
      out.actionTakeaway = item.actionTakeaway
    }
    return out
  })
}

function normalizeSchemaCohorts(editorialCohorts, exportHashes, fieldworkLabel) {
  const source = Array.isArray(editorialCohorts)
    ? editorialCohorts
    : Array.isArray(exportHashes)
      ? exportHashes
      : []

  return source.map((entry, idx) => {
    if (typeof entry === 'string') {
      return {
        label: `Instrument revision ${idx + 1}`,
        schemaHash: entry,
        fieldworkWindow: fieldworkLabel,
        responses: 0,
      }
    }
    const out = {
      label: String(entry?.label ?? `Instrument revision ${idx + 1}`),
      schemaHash: String(entry?.schemaHash ?? entry?.hash ?? ''),
      fieldworkWindow: String(entry?.fieldworkWindow ?? entry?.window ?? fieldworkLabel),
      responses: Number(entry?.responses ?? 0),
    }
    if (typeof entry?.notes === 'string' && entry.notes) {
      out.notes = entry.notes
    }
    return out
  })
}

function normalizeChangelog(raw, version, publishedAt, edition) {
  if (!Array.isArray(raw)) {
    return [{ version, date: publishedAt, summary: `Initial ${edition} release.` }]
  }
  return raw.map((entry) => {
    const out = {
      version: String(entry?.version ?? version),
      date: String(entry?.date ?? publishedAt),
      summary: String(entry?.summary ?? ''),
    }
    if (Array.isArray(entry?.errata) && entry.errata.length > 0) {
      out.errata = entry.errata.map(String)
    }
    return out
  })
}

function buildThemesSection(themes, chapterId, verifiedResponses, overrides = {}) {
  return {
    id: overrides.id ?? `${chapterId}-themes`,
    title: overrides.title ?? 'Synthesized open-text themes',
    summary:
      overrides.summary ??
      'Open-ended answers are read privately and summarized as broad non-attributable themes without verbatim quotes.',
    status: 'published',
    presentation: 'themes',
    asked: Number.isInteger(overrides.asked) ? overrides.asked : verifiedResponses,
    themes: normalizeThemes(themes, chapterId),
  }
}

function hydrateSection(sec, chapterId, secIndex, aggIndex, codebook, k, verifiedResponses, errors) {
  const secPath = `chapters[${chapterId}].sections[${secIndex}]`

  if (sec.presentation === 'themes') {
    return buildThemesSection(sec.themes ?? [], chapterId, verifiedResponses, {
      id: sec.id,
      title: sec.title,
      summary: sec.summary,
      asked: sec.asked,
    })
  }

  const questionKey = sec.questionKey
  const rowKey = sec.row ?? ''
  const cohortInfo = codebook.cohorts?.[questionKey]
  const cohort = sec.cohort !== undefined ? sec.cohort : ''

  if (!questionKey) {
    errors.push(`${secPath}: missing required "questionKey"`)
    return null
  }

  let level = sec.level ?? 'collected'
  let sliceRows = aggIndex.bySlice.get(JSON.stringify([questionKey, rowKey, cohort, level])) ?? []

  let status
  if (sec.level) {
    if (!hasPublishableNonSkipped(sliceRows)) {
      status = 'withheld'
    } else {
      status = level === 'coarse' ? 'coarsened' : 'published'
    }
  } else {
    if (hasPublishableNonSkipped(sliceRows)) {
      status = 'published'
    } else {
      const coarseRows = aggIndex.bySlice.get(JSON.stringify([questionKey, rowKey, cohort, 'coarse'])) ?? []
      if (hasPublishableNonSkipped(coarseRows)) {
        level = 'coarse'
        sliceRows = coarseRows
        status = 'coarsened'
      } else {
        status = 'withheld'
      }
    }
  }

  const questionEntry = codebook.questions?.[questionKey]
  const questionType = sec.questionType ?? questionEntry?.type ?? 'unknown'
  const asked = sliceRows.length > 0 ? Number(sliceRows[0].asked) : 0
  const notAsked = sliceRows.length > 0 ? Number(sliceRows[0].not_asked) : 0

  // Reject editorial attempts to supply a leaked or mismatched item count, while
  // allowing optional item notes keyed by value.
  const editorialNotes = new Map()
  if (Array.isArray(sec.items)) {
    for (const rawItem of sec.items) {
      if (!rawItem || typeof rawItem !== 'object') continue
      if (typeof rawItem.note === 'string' && rawItem.note.trim()) {
        editorialNotes.set(rawItem.key, rawItem.note.trim())
      }
      if (typeof rawItem.count === 'number') {
        const match = aggIndex.byCell.get(aggKey(questionKey, rowKey, cohort, level, rawItem.key))
        if (!match || match.suppressed === 'true' || match.count === '') {
          errors.push(`${secPath}.items(${rawItem.key}): attempts to supply a count for a suppressed or missing cell`)
        } else if (Number(match.count) !== rawItem.count) {
          errors.push(`${secPath}.items(${rawItem.key}): count ${rawItem.count} does not match aggregates.csv (${match.count})`)
        }
      }
    }
  }

  let maxCount = 0
  for (const r of sliceRows) {
    if (r.suppressed !== 'true' && r.count !== '') {
      const n = Number(r.count)
      if (n > maxCount) maxCount = n
    }
  }

  const items = sliceRows.map((r) => {
    const suppressed = r.suppressed === 'true' || r.count === ''
    const count = suppressed ? null : Number(r.count)
    const sharePct = computeSharePct(count, asked, suppressed)
    const barWidthPct = computeBarWidthPct(count, maxCount, suppressed)
    const item = {
      key: r.value,
      label: labelForValue(questionKey, r.value, codebook, level),
      count,
      sharePct,
      barWidthPct,
      suppressed,
    }
    const note = editorialNotes.get(r.value)
    if (note) item.note = note
    return item
  })

  const suppressedCount = items.filter((item) => item.suppressed).length
  const presentation = sec.presentation === 'table_only' ? 'table_only' : 'bars_and_table'

  const cohortNote = sec.cohortNote ?? (cohort && cohortInfo ? cohortInfo.note : '')
  const coarsenedNote =
    sec.coarsenedNote ??
    (status === 'coarsened'
      ? `Individual options were grouped into broader bands to protect small cells (k = ${k}).`
      : '')
  const withheldReason =
    status === 'withheld'
      ? sec.withheldReason ?? `Fewer than ${k} publishable responses after complementary suppression.`
      : ''
  const footnote =
    sec.footnote ??
    sec.suppressedNote ??
    (suppressedCount > 0 && status !== 'withheld'
      ? `${suppressedCount} option(s) suppressed to protect small cells (k = ${k}) and prevent back-calculation.`
      : '')

  return {
    id: sec.id ?? `${chapterId}-${questionKey}${rowKey ? `-${rowKey}` : ''}`,
    questionKey,
    ...(rowKey ? { row: rowKey } : {}),
    ...(cohort ? { cohort } : {}),
    title: sec.title ?? questionEntry?.title ?? questionKey,
    summary: sec.summary ?? '',
    status,
    presentation,
    multipleChoice: questionType === 'multi_choice',
    asked,
    notAsked,
    level,
    cohortNote,
    coarsenedNote,
    withheldReason,
    footnote,
    items,
  }
}

function renderReportMarkdown({ report, manifest, methodologyText, disclosureText }) {
  const lines = [
    `# ${report.title}`,
    '',
  ]
  if (report.subtitle) {
    lines.push(`*${report.subtitle}*`, '')
  }

  lines.push(
    `- **Edition**: ${report.edition} (${report.version})`,
    `- **Published**: ${report.publishedAt}`,
    `- **Fieldwork window**: ${report.fieldworkLabel || manifest.fieldworkLabel || 'Not specified'}`,
    `- **Verified responses**: ${report.verifiedResponses}`,
  )
  if (manifest.excludedCount > 0) {
    lines.push(
      `- **Excluded test submissions**: ${manifest.excludedCount}${manifest.excludedNote ? ` (${manifest.excludedNote})` : ''}`,
    )
  }
  lines.push(
    `- **Small-cell floor**: \`k = ${report.kThreshold}\` (aggregate-only, complementary suppression)`,
    `- **License**: [${report.license.name}](${report.license.url})`,
    '',
  )

  if (report.optInCaveat) {
    lines.push(`**Methodological note:** ${report.optInCaveat}`, '')
  }

  if (report.takeaways.length > 0) {
    lines.push('## Key takeaways', '')
    for (const item of report.takeaways) {
      const parts = [`**${item.finding}**`]
      if (item.basis) parts.push(item.basis)
      if (item.action) parts.push(`Action: ${item.action}`)
      lines.push(`- ${parts.join(' ')}`)
    }
    lines.push('')
  }

  for (const chapter of report.chapters) {
    lines.push(`## ${chapter.title}`, '')
    if (chapter.lead) lines.push(chapter.lead, '')

    for (const sec of chapter.sections) {
      if (sec.presentation === 'themes') {
        lines.push(`### ${sec.title}`, '')
        if (sec.summary) lines.push(sec.summary, '')
        for (const theme of sec.themes ?? []) {
          const suffix = theme.summary ? `: ${theme.summary}` : ''
          lines.push(`- **${theme.title}**${suffix}`)
        }
        lines.push('')
        continue
      }

      lines.push(`### ${sec.title}`, '')
      if (sec.summary) lines.push(sec.summary, '')
      lines.push(
        `*Asked: ${sec.asked} · Not asked: ${sec.notAsked} · Granularity: \`${sec.level}\` · Status: \`${sec.status}\`*`,
        '',
      )
      if (sec.cohortNote) lines.push(`*Cohort note: ${sec.cohortNote}*`, '')
      if (sec.coarsenedNote) lines.push(`*${sec.coarsenedNote}*`, '')

      if (sec.status === 'withheld') {
        lines.push(`> Withheld: ${sec.withheldReason}`, '')
        continue
      }

      lines.push('| Option | Count | Share of asked |')
      lines.push('|---|---:|---:|')
      for (const item of sec.items) {
        if (item.suppressed) {
          lines.push(`| ${item.label} | suppressed | N/A |`)
        } else {
          const share = item.sharePct !== null ? `${item.sharePct.toFixed(1)}%` : 'N/A'
          lines.push(`| ${item.label} | ${item.count} | ${share} |`)
        }
      }
      lines.push('')
      if (sec.footnote) lines.push(`*${sec.footnote}*`, '')
    }
  }

  if (report.commitments.length > 0) {
    lines.push('## Commitments', '')
    for (const commitment of report.commitments) {
      const timeline = commitment.timeline ? ` (${commitment.timeline})` : ''
      const detail = commitment.detail ? `: ${commitment.detail}` : ''
      lines.push(`- **${commitment.title}**${timeline}${detail}`)
    }
    lines.push('')
  }

  lines.push('## Methodology', '', methodologyText.trim(), '')
  lines.push('## Disclosure summary', '', disclosureText.trim(), '')
  lines.push(
    '## Permanent URLs',
    '',
    `- Report (latest): \`/${report.edition}\``,
    `- Report (Markdown): \`/${report.edition}/report.md\``,
    `- Data page (this version): \`/${report.edition}/data?version=${report.version}\``,
    `- Data bundle (immutable): \`/data/${report.edition}/${report.version}/manifest.json\``,
    `- Data bundle (latest): \`/data/${report.edition}/latest/manifest.json\``,
    `- License: [${report.license.name}](${report.license.url}), with attribution to State of Davao Web / webDavao`,
    '',
  )

  return `${lines.join('\n')}\n`
}

function listFilesRecursive(dir, root = dir) {
  const results = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, root))
    } else {
      results.push(relative(root, full).split(sep).join('/'))
    }
  }
  return results.sort()
}

export function packRelease({
  publicDir,
  editorialPath,
  methodologyPath,
  outDir,
  version = 'v1',
  commit = '',
  force = false,
}) {
  const absOut = resolve(outDir)
  if (existsSync(absOut) && readdirSync(absOut).length > 0 && !force) {
    throw new Error(
      `Release directory "${outDir}" already exists and is non-empty. Releases are immutable: mint a new version (e.g. v2) or pass --force explicitly.`,
    )
  }

  for (const name of REQUIRED_PUBLIC_FILES) {
    const p = join(publicDir, name)
    if (!existsSync(p)) throw new Error(`Missing required public export file: ${p}`)
  }

  const publicFiles = listFilesRecursive(publicDir)
  for (const rel of publicFiles) {
    if (FORBIDDEN_RELEASE_FILE.test(rel)) {
      throw new Error(`Forbidden record-level or open-text file found in public dir: ${rel}`)
    }
  }

  const aggregatesRaw = readFileSync(join(publicDir, 'aggregates.csv'), 'utf8')
  const { columns, rows: aggregateRows } = parseCsv(aggregatesRaw)
  if (JSON.stringify(columns) !== JSON.stringify(AGGREGATE_COLUMNS)) {
    throw new Error(
      `Unexpected aggregates.csv columns: got [${columns.join(', ')}], expected [${AGGREGATE_COLUMNS.join(', ')}]`,
    )
  }

  const exportMeta = JSON.parse(readFileSync(join(publicDir, 'export-meta.json'), 'utf8'))
  const codebook = JSON.parse(readFileSync(join(publicDir, 'codebook.json'), 'utf8'))
  const disclosureText = readFileSync(join(publicDir, 'disclosure.md'), 'utf8')
  const methodologyText = readFileSync(methodologyPath, 'utf8')
  const editorial = JSON.parse(readFileSync(editorialPath, 'utf8'))

  if (!editorial || typeof editorial !== 'object' || Array.isArray(editorial)) {
    throw new Error('editorial.json must be a JSON object')
  }

  const k = Number(exportMeta.k)
  const aggIssues = auditAggregates(aggregateRows, { k })
  if (aggIssues.length > 0) {
    throw new Error(`aggregates.csv failed suppression audit:\n- ${aggIssues.slice(0, 10).join('\n- ')}`)
  }

  const verifiedResponses = Number(exportMeta.verifiedResponses)
  const aggIndex = indexAggregates(aggregateRows)
  const errors = [
    ...scanEditorialObject(editorial),
    ...validateCitations(editorial.citations, aggIndex),
  ]

  const chapters = (editorial.chapters ?? []).map((chapter, ci) => {
    const cid = chapter.id ?? `chapter-${ci + 1}`
    const sections = (chapter.sections ?? [])
      .map((sec, si) =>
        hydrateSection(sec, cid, si, aggIndex, codebook, k, verifiedResponses, errors),
      )
      .filter(Boolean)

    if (
      Array.isArray(chapter.themes) &&
      chapter.themes.length > 0 &&
      !sections.some((s) => s.presentation === 'themes')
    ) {
      sections.push(buildThemesSection(chapter.themes, cid, verifiedResponses))
    }

    return {
      id: cid,
      title: String(chapter.title ?? cid),
      lead: String(chapter.lead ?? chapter.intro ?? ''),
      sections,
    }
  })

  if (errors.length > 0) {
    throw new Error(`Release validation failed:\n- ${errors.join('\n- ')}`)
  }

  const edition = String(editorial.edition ?? exportMeta.edition)
  const publishedAt = String(editorial.publishedAt ?? new Date().toISOString().slice(0, 10))
  const fieldworkStart = String(editorial.fieldworkStart ?? editorial.fieldworkWindow?.start ?? '')
  const fieldworkEnd = String(editorial.fieldworkEnd ?? editorial.fieldworkWindow?.end ?? '')
  const fieldworkLabel = String(editorial.fieldworkLabel ?? editorial.fieldworkWindow?.label ?? '')
  const openTextPolicy = String(editorial.openTextPolicy ?? DEFAULT_OPEN_TEXT_POLICY)

  const methodologySummary = Array.isArray(editorial.methodologySummary)
    ? editorial.methodologySummary.map(String)
    : typeof editorial.methodology?.summary === 'string' && editorial.methodology.summary.trim()
      ? [editorial.methodology.summary.trim()]
      : []

  const disclosureSummary = Array.isArray(editorial.disclosureSummary)
    ? editorial.disclosureSummary.map(String)
    : [
        `Minimum group size k = ${k} with complementary suppression applied to every published table.`,
        openTextPolicy,
      ]

  const report = {
    edition,
    version,
    isSyntheticDemo: false,
    title: String(editorial.title ?? `State of Davao Web ${edition}`),
    subtitle: String(editorial.subtitle ?? ''),
    publishedAt,
    fieldworkLabel,
    verifiedResponses,
    kThreshold: k,
    license: { ...CC_BY_4 },
    optInCaveat: String(editorial.optInCaveat ?? editorial.caveatBanner ?? ''),
    takeaways: normalizeTakeaways(editorial.takeaways),
    commitments: normalizeCommitments(editorial.commitments ?? editorial.communityActions),
    chapters,
    methodologySummary,
    disclosureSummary,
    limitations: Array.isArray(editorial.limitations) ? editorial.limitations.map(String) : [],
  }

  const suppressedCellsCount = aggregateRows.filter((r) => r.suppressed === 'true').length
  const manifest = {
    edition,
    version,
    title: report.title,
    publishedAt,
    fieldworkLabel,
    fieldworkStart,
    fieldworkEnd,
    verifiedResponses,
    excludedCount: Number(exportMeta.excludedCount ?? 0),
    excludedNote: String(exportMeta.excludedNote ?? ''),
    recruitment: String(editorial.recruitment ?? ''),
    kThreshold: k,
    aggregateRows: aggregateRows.length,
    suppressedCells: suppressedCellsCount,
    recordLevelPublished: false,
    openTextPolicy,
    license: { ...CC_BY_4 },
    exportCommit: String(commit || editorial.exportCommit || ''),
    shuffleSeed:
      exportMeta.seed !== undefined && exportMeta.seed !== null ? String(exportMeta.seed) : '',
    schemaCohorts: normalizeSchemaCohorts(
      editorial.schemaCohorts,
      exportMeta.schemaHashes,
      fieldworkLabel,
    ),
    files: [],
    changelog: normalizeChangelog(editorial.changelog, version, publishedAt, edition),
  }

  if (existsSync(absOut) && force) {
    rmSync(absOut, { recursive: true, force: true })
  }
  ensureDir(absOut)

  copyFileSync(join(publicDir, 'aggregates.csv'), join(absOut, 'aggregates.csv'))
  copyFileSync(join(publicDir, 'codebook.json'), join(absOut, 'codebook.json'))
  copyFileSync(join(publicDir, 'disclosure.md'), join(absOut, 'disclosure.md'))
  copyFileSync(methodologyPath, join(absOut, 'methodology.md'))
  copyFileSync(join(publicDir, 'README.md'), join(absOut, 'README.md'))
  writeJson(join(absOut, 'report.json'), report)
  writeText(
    join(absOut, 'report.md'),
    renderReportMarkdown({ report, manifest, methodologyText, disclosureText }),
  )

  const bundleFiles = [
    'aggregates.csv',
    'codebook.json',
    'disclosure.md',
    'methodology.md',
    'README.md',
    'report.json',
    'report.md',
  ].sort()

  manifest.files = bundleFiles.map((name) => {
    const filePath = join(absOut, name)
    const buf = readFileSync(filePath)
    const contentType = CONTENT_TYPES[name] ?? 'application/octet-stream'
    return {
      name,
      description: FILE_DESCRIPTIONS[name] ?? 'Published release artifact.',
      format: inferFormat(name, contentType),
      contentType,
      sizeBytes: statSync(filePath).size,
      sha256: sha256Buffer(buf),
    }
  })

  writeJson(join(absOut, 'manifest.json'), manifest)

  return { outDir: absOut, manifest, report }
}

export function verifyRelease(releaseDir) {
  const absDir = resolve(releaseDir)
  const errors = []

  if (!existsSync(absDir)) {
    return { ok: false, errors: [`Release directory does not exist: ${releaseDir}`], filesChecked: 0 }
  }

  const allFiles = listFilesRecursive(absDir)
  for (const rel of allFiles) {
    if (FORBIDDEN_RELEASE_FILE.test(rel)) {
      errors.push(`Forbidden file present in release bundle: ${rel}`)
    }
  }

  const manifestPath = join(absDir, 'manifest.json')
  if (!existsSync(manifestPath)) {
    return { ok: false, errors: [...errors, 'Missing manifest.json'], filesChecked: 0 }
  }

  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (err) {
    return { ok: false, errors: [...errors, `Invalid manifest.json: ${err.message}`], filesChecked: 0 }
  }

  if (manifest.recordLevelPublished !== false) {
    errors.push('manifest.json recordLevelPublished must be false')
  }

  if (!Number.isInteger(manifest.kThreshold) || manifest.kThreshold < 1) {
    errors.push('manifest.json kThreshold must be a positive integer')
  }

  const listed = new Set()
  let filesChecked = 0
  for (const entry of manifest.files ?? []) {
    const rel = entry.name
    if (!rel || rel.includes('..') || rel.startsWith('/')) {
      errors.push(`Invalid manifest file path: ${rel}`)
      continue
    }
    listed.add(rel)
    const full = join(absDir, rel)
    if (!existsSync(full)) {
      errors.push(`Missing file listed in manifest.json: ${rel}`)
      continue
    }
    const buf = readFileSync(full)
    const actualBytes = buf.length
    const actualSha = sha256Buffer(buf)
    if (!Number.isInteger(entry.sizeBytes) || actualBytes !== entry.sizeBytes) {
      errors.push(`Byte size mismatch for ${rel}: expected ${entry.sizeBytes}, got ${actualBytes}`)
    }
    if (actualSha !== entry.sha256) {
      errors.push(`SHA-256 mismatch for ${rel}: expected ${entry.sha256}, got ${actualSha}`)
    }
    filesChecked += 1
  }

  for (const rel of allFiles) {
    if (rel === 'manifest.json') continue
    if (!listed.has(rel)) {
      errors.push(`Unexpected unlisted file in release bundle: ${rel}`)
    }
  }

  // Validate aggregates.csv and cross-check report.json counts and precomputed metrics.
  const aggPath = join(absDir, 'aggregates.csv')
  const reportPath = join(absDir, 'report.json')
  if (existsSync(aggPath)) {
    const { columns, rows } = parseCsv(readFileSync(aggPath, 'utf8'))
    if (JSON.stringify(columns) !== JSON.stringify(AGGREGATE_COLUMNS)) {
      errors.push(`Unexpected aggregates.csv columns: [${columns.join(', ')}]`)
    }
    const k = Number.isInteger(manifest.kThreshold) && manifest.kThreshold >= 1
      ? manifest.kThreshold
      : 5
    for (const issue of auditAggregates(rows, { k })) {
      errors.push(`aggregates.csv: ${issue}`)
    }

    if (existsSync(reportPath)) {
      const aggIndex = indexAggregates(rows)
      let report
      try {
        report = JSON.parse(readFileSync(reportPath, 'utf8'))
      } catch (err) {
        errors.push(`Invalid report.json: ${err.message}`)
        report = null
      }

      if (report) {
        for (const chapter of report.chapters ?? []) {
          for (const sec of chapter.sections ?? []) {
            if (sec.presentation === 'themes') {
              if (Array.isArray(sec.items) && sec.items.length > 0) {
                errors.push(`report.json ${sec.id}: themes section must not contain aggregate items`)
              }
              continue
            }

            const rowKey = sec.row ?? ''
            const cohort = sec.cohort ?? ''
            const level = sec.level ?? 'collected'
            const sliceRows =
              aggIndex.bySlice.get(JSON.stringify([sec.questionKey, rowKey, cohort, level])) ?? []

            let maxCount = 0
            for (const r of sliceRows) {
              if (r.suppressed !== 'true' && r.count !== '') {
                const n = Number(r.count)
                if (n > maxCount) maxCount = n
              }
            }

            for (const item of sec.items ?? []) {
              const match = aggIndex.byCell.get(
                aggKey(sec.questionKey, rowKey, cohort, level, item.key),
              )
              if (!match) {
                errors.push(
                  `report.json ${sec.id}/${item.key}: no matching cell in aggregates.csv`,
                )
                continue
              }
              const isSuppressed = match.suppressed === 'true' || match.count === ''
              if (isSuppressed) {
                if (item.suppressed !== true || item.count !== null) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: leaked count (${JSON.stringify(item.count)}) for suppressed cell`,
                  )
                }
                if (item.sharePct !== null) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: suppressed cell must have sharePct null, got ${JSON.stringify(item.sharePct)}`,
                  )
                }
                if (item.barWidthPct !== 0) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: suppressed cell must have barWidthPct 0, got ${JSON.stringify(item.barWidthPct)}`,
                  )
                }
              } else {
                const expectedCount = Number(match.count)
                const expectedAsked = Number(match.asked)
                const expectedSharePct = computeSharePct(expectedCount, expectedAsked, false)
                const expectedBarWidthPct = computeBarWidthPct(expectedCount, maxCount, false)

                if (item.suppressed === true || item.count !== expectedCount) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: count ${JSON.stringify(item.count)} does not match aggregates.csv (${match.count})`,
                  )
                }
                if (item.sharePct !== expectedSharePct) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: sharePct ${JSON.stringify(item.sharePct)} does not match expected ${expectedSharePct}`,
                  )
                }
                if (item.barWidthPct !== expectedBarWidthPct) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: barWidthPct ${JSON.stringify(item.barWidthPct)} does not match expected ${expectedBarWidthPct}`,
                  )
                }
              }
            }
          }
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, filesChecked }
}
