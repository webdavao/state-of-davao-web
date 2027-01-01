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
      errors.push(`${label}: cites a suppressed cell — suppressed counts must never be cited`)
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

function hydrateSection(sec, chapterId, secIndex, aggIndex, codebook, k, errors) {
  const secPath = `chapters[${chapterId}].sections[${secIndex}]`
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

  // Reject any editorial attempt to supply a leaked or mismatched item count.
  if (Array.isArray(sec.items)) {
    for (const rawItem of sec.items) {
      if (rawItem && typeof rawItem.count === 'number') {
        const match = aggIndex.byCell.get(aggKey(questionKey, rowKey, cohort, level, rawItem.key))
        if (!match || match.suppressed === 'true' || match.count === '') {
          errors.push(`${secPath}.items(${rawItem.key}): attempts to supply a count for a suppressed or missing cell`)
        } else if (Number(match.count) !== rawItem.count) {
          errors.push(`${secPath}.items(${rawItem.key}): count ${rawItem.count} does not match aggregates.csv (${match.count})`)
        }
      }
    }
  }

  const items = sliceRows.map((r) => ({
    key: r.value,
    label: labelForValue(questionKey, r.value, codebook, level),
    count: r.suppressed === 'true' || r.count === '' ? null : Number(r.count),
    suppressed: r.suppressed === 'true',
  }))

  const suppressedCount = items.filter((item) => item.suppressed).length
  const presentation =
    status === 'withheld'
      ? 'withheld'
      : sec.presentation === 'table_only'
        ? 'table_only'
        : 'bars_and_table'

  const cohortNote =
    sec.cohortNote ??
    (cohort && cohortInfo ? cohortInfo.note : '')

  const withheldReason =
    status === 'withheld'
      ? sec.withheldReason ?? `Fewer than ${k} publishable responses after complementary suppression.`
      : ''

  const suppressedNote =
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
    questionType,
    asked,
    notAsked,
    cohortNote,
    level,
    status,
    withheldReason,
    presentation,
    items,
    suppressedNote,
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
    `- **Fieldwork window**: ${report.fieldworkLabel || manifest.fieldworkWindow.label || 'Not specified'}`,
    `- **Verified responses**: ${report.verifiedResponses}`,
  )
  if (manifest.sample.excludedCount > 0) {
    lines.push(
      `- **Excluded test submissions**: ${manifest.sample.excludedCount}${manifest.sample.excludedNote ? ` (${manifest.sample.excludedNote})` : ''}`,
    )
  }
  lines.push(
    `- **Small-cell floor**: \`k = ${report.k}\` (aggregate-only, complementary suppression)`,
    `- **License**: [${report.license.name}](${report.license.url})`,
    '',
  )

  if (report.caveatBanner) {
    lines.push(`**Methodological note:** ${report.caveatBanner}`, '')
  }

  if (report.takeaways.length > 0) {
    lines.push('## Key takeaways', '')
    for (const item of report.takeaways) {
      if (typeof item === 'string') {
        lines.push(`- ${item}`)
      } else if (item.finding) {
        const parts = [`**${item.finding}**`]
        if (item.basis) parts.push(item.basis)
        if (item.action) parts.push(`Action: ${item.action}`)
        lines.push(`- ${parts.join(' ')}`)
      } else {
        const heading = item.title ? `**${item.title}:** ` : ''
        lines.push(`- ${heading}${item.summary ?? item.text ?? ''}`)
      }
    }
    lines.push('')
  }

  for (const chapter of report.chapters) {
    lines.push(`## ${chapter.title}`, '')
    if (chapter.intro) lines.push(chapter.intro, '')

    for (const sec of chapter.sections) {
      lines.push(`### ${sec.title}`, '')
      if (sec.summary) lines.push(sec.summary, '')
      lines.push(
        `*Asked: ${sec.asked} · Not asked: ${sec.notAsked} · Granularity: \`${sec.level}\` · Status: \`${sec.status}\`*`,
        '',
      )
      if (sec.cohortNote) lines.push(`*Cohort note: ${sec.cohortNote}*`, '')

      if (sec.status === 'withheld') {
        lines.push(`> Withheld: ${sec.withheldReason}`, '')
        continue
      }

      lines.push('| Option | Count | Share of asked |')
      lines.push('|---|---:|---:|')
      for (const item of sec.items) {
        if (item.suppressed) {
          lines.push(`| ${item.label} | suppressed | — |`)
        } else {
          const share = sec.asked > 0 ? `${((item.count / sec.asked) * 100).toFixed(1)}%` : '—'
          lines.push(`| ${item.label} | ${item.count} | ${share} |`)
        }
      }
      lines.push('')
      if (sec.suppressedNote) lines.push(`*${sec.suppressedNote}*`, '')
    }

    if (Array.isArray(chapter.themes) && chapter.themes.length > 0) {
      lines.push('### Open-text themes (aggregate synthesis)', '')
      for (const theme of chapter.themes) {
        if (typeof theme === 'string') {
          lines.push(`- ${theme}`)
        } else {
          lines.push(`- **${theme.title ?? theme.label}**: ${theme.summary ?? theme.description ?? ''}`)
        }
      }
      lines.push('')
    }
  }

  if (Array.isArray(report.communityActions) && report.communityActions.length > 0) {
    lines.push('## Community actions', '')
    for (const action of report.communityActions) {
      if (typeof action === 'string') {
        lines.push(`- ${action}`)
      } else {
        lines.push(`- **${action.title ?? action.label}**: ${action.summary ?? action.description ?? ''}`)
      }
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
    `- License: [${report.license.name}](${report.license.url}) — attribution to State of Davao Web / webDavao`,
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
      `Release directory "${outDir}" already exists and is non-empty. Releases are immutable — mint a new version (e.g. v2) or pass --force explicitly.`,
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

  const aggIndex = indexAggregates(aggregateRows)
  const errors = [
    ...scanEditorialObject(editorial),
    ...validateCitations(editorial.citations, aggIndex),
  ]

  const chapters = (editorial.chapters ?? []).map((chapter, ci) => {
    const cid = chapter.id ?? `chapter-${ci + 1}`
    const sections = (chapter.sections ?? []).map((sec, si) =>
      hydrateSection(sec, cid, si, aggIndex, codebook, k, errors),
    )
    return {
      id: cid,
      title: chapter.title ?? cid,
      intro: chapter.intro ?? '',
      sections: sections.filter(Boolean),
      themes: Array.isArray(chapter.themes) ? chapter.themes : [],
    }
  })

  if (errors.length > 0) {
    throw new Error(`Release validation failed:\n- ${errors.join('\n- ')}`)
  }

  const edition = String(editorial.edition ?? exportMeta.edition)
  const publishedAt = editorial.publishedAt ?? new Date().toISOString().slice(0, 10)
  const fieldworkWindow = editorial.fieldworkWindow ?? {
    start: '',
    end: '',
    label: editorial.fieldworkLabel ?? '',
  }
  const fieldworkLabel = editorial.fieldworkLabel ?? fieldworkWindow.label ?? ''

  const report = {
    edition,
    version,
    isSyntheticDemo: false,
    title: editorial.title ?? `State of Davao Web ${edition}`,
    subtitle: editorial.subtitle ?? '',
    publishedAt,
    fieldworkLabel,
    verifiedResponses: Number(exportMeta.verifiedResponses),
    k,
    license: { ...CC_BY_4 },
    caveatBanner: editorial.caveatBanner ?? '',
    takeaways: Array.isArray(editorial.takeaways) ? editorial.takeaways : [],
    chapters,
    methodology: editorial.methodology ?? {
      summary: '',
      file: 'methodology.md',
    },
    communityActions: Array.isArray(editorial.communityActions) ? editorial.communityActions : [],
  }

  const manifest = {
    edition,
    version,
    title: report.title,
    publishedAt,
    fieldworkWindow: {
      start: fieldworkWindow.start ?? '',
      end: fieldworkWindow.end ?? '',
      label: fieldworkLabel,
    },
    license: { ...CC_BY_4 },
    sample: {
      verifiedResponses: Number(exportMeta.verifiedResponses),
      excludedCount: Number(exportMeta.excludedCount ?? 0),
      excludedNote: exportMeta.excludedNote ?? '',
      recruitment: editorial.recruitment ?? '',
    },
    disclosure: {
      k,
      aggregateOnly: true,
      complementarySuppression: true,
      openTextPolicy:
        editorial.openTextPolicy ??
        'No verbatim open-text responses are published. Open text is reviewed internally for aggregate theme synthesis only.',
    },
    reproducibility: {
      exportCommit: commit || editorial.exportCommit || '',
      seed: exportMeta.seed,
      schemaHashes: exportMeta.schemaHashes ?? [],
    },
    changelog: Array.isArray(editorial.changelog)
      ? editorial.changelog
      : [{ version, date: publishedAt, summary: `Initial ${edition} release.` }],
    files: [],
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
    return {
      name,
      sha256: sha256Buffer(buf),
      bytes: statSync(filePath).size,
      contentType: CONTENT_TYPES[name] ?? 'application/octet-stream',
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

  if (manifest.disclosure?.aggregateOnly !== true) {
    errors.push('manifest.json disclosure.aggregateOnly must be true')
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
    if (actualBytes !== entry.bytes) {
      errors.push(`Byte size mismatch for ${rel}: expected ${entry.bytes}, got ${actualBytes}`)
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

  // Validate aggregates.csv and cross-check report.json for leaked suppressed counts.
  const aggPath = join(absDir, 'aggregates.csv')
  const reportPath = join(absDir, 'report.json')
  if (existsSync(aggPath)) {
    const { columns, rows } = parseCsv(readFileSync(aggPath, 'utf8'))
    if (JSON.stringify(columns) !== JSON.stringify(AGGREGATE_COLUMNS)) {
      errors.push(`Unexpected aggregates.csv columns: [${columns.join(', ')}]`)
    }
    const k = Number(manifest.disclosure?.k ?? 5)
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
            const rowKey = sec.row ?? ''
            const cohort = sec.cohort ?? ''
            const level = sec.level ?? 'collected'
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
                if (item.suppressed !== true || (item.count !== null && item.count !== undefined && item.count !== '')) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: leaked count (${JSON.stringify(item.count)}) for suppressed cell`,
                  )
                }
              } else {
                if (item.suppressed === true || item.count !== Number(match.count)) {
                  errors.push(
                    `report.json ${sec.id}/${item.key}: count ${JSON.stringify(item.count)} does not match aggregates.csv (${match.count})`,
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
