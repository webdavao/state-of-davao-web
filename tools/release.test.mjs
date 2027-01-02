import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'

import {
  computeBarWidthPct,
  computeSharePct,
  packRelease,
  parseCsv,
  verifyRelease,
} from './lib/release.mjs'

const workspace = mkdtempSync(join(tmpdir(), 'sodw-release-'))
const repoRoot = new URL('..', import.meta.url).pathname
after(() => rmSync(workspace, { recursive: true, force: true }))

const SCHEMA = {
  edition: '2026',
  version: '2026.1',
  sections: [
    {
      key: 's',
      title: 'Survey',
      questions: [
        {
          key: 'primary_role',
          type: 'single_choice',
          title: 'Primary role',
          options: [
            { key: 'frontend', label: 'Frontend developer' },
            { key: 'backend', label: 'Backend developer' },
            { key: 'qa', label: 'QA engineer' },
            { key: 'security', label: 'Security engineer' },
          ],
        },
        {
          key: 'monthly_salary_php',
          type: 'single_choice',
          title: 'Monthly salary (PHP)',
          options: [
            { key: 'under_20k', label: 'Under ₱20,000' },
            { key: '20k_35k', label: '₱20,000–₱35,000' },
            { key: '35k_50k', label: '₱35,000–₱50,000' },
            { key: '50k_80k', label: '₱50,000–₱80,000' },
            { key: '80k_120k', label: '₱80,000–₱120,000' },
          ],
        },
        {
          key: 'rare_q',
          type: 'single_choice',
          title: 'Rare question',
          options: [
            { key: 'a', label: 'Option A' },
            { key: 'b', label: 'Option B' },
            { key: 'c', label: 'Option C' },
          ],
        },
      ],
    },
  ],
}

const hashOf = (val) => createHash('sha256').update(JSON.stringify(val), 'utf8').digest('hex')

function buildExportPublicDir(name) {
  const dbPath = join(workspace, `${name}.db`)
  const outDir = join(workspace, `${name}-export`)
  const db = new DatabaseSync(dbPath)
  db.exec(`
    create table responses (id text primary key, edition text, schema_version text, schema_hash text, source text, created text);
    create table answers (id text primary key, response text, edition text, question_key text, row_key text, value_key text, value_text text, value_number real, created text);
    create table report_subscribers (id text primary key, email text, edition text);
    create table schema_snapshots (id text primary key, edition text, version text, hash text, schema text, created text);
  `)

  const hash = hashOf(SCHEMA)
  db.prepare('insert into schema_snapshots values (?,?,?,?,?,?)').run(
    's1', '2026', '2026.1', hash, JSON.stringify(SCHEMA), '2026-01-01',
  )
  const insR = db.prepare('insert into responses values (?,?,?,?,?,?)')
  const insA = db.prepare('insert into answers values (?,?,?,?,?,?,?,?,?)')
  let aid = 0
  const ans = (r, q, v) => insA.run(`a${aid++}`, r, '2026', q, '', v, '', null, '2026-03-01')

  // 28 total responses:
  // primary_role: frontend=16, backend=10, qa=2, security=0 (complementary suppresses backend, qa, security -> frontend=16 visible!)
  // monthly_salary_php: under_20k=4, 20k_35k=4, 35k_50k=4 (coarse under_50k=12), 50k_80k=4, 80k_120k=4 (coarse 50k_120k=8), skipped=8
  // rare_q: a=2, b=1, c=0, skipped=25 (all non-skipped suppressed -> withheld)
  for (let i = 0; i < 28; i++) {
    const id = `resp${i}`
    insR.run(id, '2026', '2026.1', hash, 'web', '2026-03-01')
    if (i < 16) ans(id, 'primary_role', 'frontend')
    else if (i < 26) ans(id, 'primary_role', 'backend')
    else ans(id, 'primary_role', 'qa')

    if (i < 4) ans(id, 'monthly_salary_php', 'under_20k')
    else if (i < 8) ans(id, 'monthly_salary_php', '20k_35k')
    else if (i < 12) ans(id, 'monthly_salary_php', '35k_50k')
    else if (i < 16) ans(id, 'monthly_salary_php', '50k_80k')
    else if (i < 20) ans(id, 'monthly_salary_php', '80k_120k')

    if (i < 2) ans(id, 'rare_q', 'a')
    else if (i === 2) ans(id, 'rare_q', 'b')
  }
  db.close()

  const run = spawnSync(
    process.execPath,
    [
      'tools/export.mjs',
      '--db', dbPath,
      '--edition', '2026',
      '--out', outDir,
      '--k', '5',
      '--seed', '42',
      '--excluded-count', '2',
      '--excluded-note', 'internal smoke test',
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  )
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
  return join(outDir, 'public')
}

function makeEditorial(overrides = {}) {
  return {
    edition: '2026',
    title: 'State of Davao Web 2026',
    subtitle: 'Synthetic fixture report',
    publishedAt: '2026-05-01',
    fieldworkWindow: { start: '2026-03-01', end: '2026-04-15', label: 'March 1 – April 15, 2026' },
    caveatBanner: 'Opt-in community survey.',
    recruitment: 'Shared through local meetups and community channels.',
    takeaways: [{ title: 'Frontend leads', summary: 'Frontend is the largest published role.' }],
    citations: [
      { question: 'primary_role', value: 'frontend', expectedCount: 16, expectedAsked: 28 },
      { question: 'monthly_salary_php', value: 'under_50k', level: 'coarse', expectedCount: 12 },
    ],
    chapters: [
      {
        id: 'roles',
        title: 'Roles & Pay',
        intro: 'Overview of respondent roles and grouped compensation.',
        sections: [
          { id: 'role-dist', questionKey: 'primary_role', summary: 'Role distribution.' },
          { id: 'salary-dist', questionKey: 'monthly_salary_php', summary: 'Coarsened pay bands.' },
          { id: 'rare-dist', questionKey: 'rare_q', summary: 'Withheld due to small cells.' },
        ],
        themes: [{ title: 'Community hiring', summary: 'Senior hiring remains a recurring theme.' }],
      },
    ],
    methodology: { summary: 'Aggregate-only methodology.' },
    communityActions: [{ title: 'Share the dataset', summary: 'Reuse under CC BY 4.0.' }],
    ...overrides,
  }
}

describe('parseCsv', () => {
  it('handles quoted commas, escaped quotes, and embedded newlines', () => {
    const parsed = parseCsv('a,b\n"hello, ""world""","line1\nline2"\n')
    assert.deepEqual(parsed.columns, ['a', 'b'])
    assert.deepEqual(parsed.rows, [{ a: 'hello, "world"', b: 'line1\nline2' }])
  })
})

describe('release packer & verifier', () => {
  const publicDir = buildExportPublicDir('fixture')
  const methodologyPath = join(workspace, 'methodology.md')
  writeFileSync(methodologyPath, '# Methodology\n\nOpt-in survey of Davao developers.\n', 'utf8')

  it('packs an immutable bundle with valid report.json, report.md, and manifest.json', () => {
    const editorialPath = join(workspace, 'editorial.json')
    writeFileSync(editorialPath, JSON.stringify(makeEditorial(), null, 2), 'utf8')
    const outDir = join(workspace, 'editions-v1')

    const { manifest, report } = packRelease({
      publicDir,
      editorialPath,
      methodologyPath,
      outDir,
      version: 'v1',
      commit: 'abc1234',
    })

    // Canonical top-level report.json contract
    assert.equal(report.edition, '2026')
    assert.equal(report.version, 'v1')
    assert.equal(report.isSyntheticDemo, false)
    assert.equal(report.verifiedResponses, 28)
    assert.equal(report.kThreshold, 5)
    assert.equal(report.k, undefined)
    assert.equal(report.optInCaveat, 'Opt-in community survey.')
    assert.equal(report.caveatBanner, undefined)
    assert.equal(report.communityActions, undefined)
    assert.deepEqual(report.license, {
      name: 'CC BY 4.0',
      url: 'https://creativecommons.org/licenses/by/4.0/',
    })
    assert.deepEqual(report.takeaways, [
      {
        id: 'takeaway-1',
        finding: 'Frontend leads',
        basis: 'Frontend is the largest published role.',
        action: '',
      },
    ])
    assert.deepEqual(report.commitments, [
      {
        title: 'Share the dataset',
        timeline: 'Planned',
        detail: 'Reuse under CC BY 4.0.',
      },
    ])
    assert.deepEqual(report.methodologySummary, ['Aggregate-only methodology.'])
    assert.equal(report.disclosureSummary.length, 2)
    assert.ok(report.disclosureSummary[0].includes('k = 5'))
    assert.deepEqual(report.limitations, [])

    const chapter = report.chapters[0]
    assert.equal(chapter.lead, 'Overview of respondent roles and grouped compensation.')
    assert.equal(chapter.intro, undefined)
    assert.equal(chapter.themes, undefined)

    const sections = chapter.sections
    const roleSec = sections.find((s) => s.id === 'role-dist')
    assert.equal(roleSec.status, 'published')
    assert.equal(roleSec.level, 'collected')
    assert.equal(roleSec.presentation, 'bars_and_table')
    assert.equal(roleSec.multipleChoice, false)
    assert.ok(roleSec.footnote.includes('k = 5'))
    const frontend = roleSec.items.find((i) => i.key === 'frontend')
    assert.equal(frontend.count, 16)
    assert.equal(frontend.sharePct, computeSharePct(16, 28, false))
    assert.equal(frontend.sharePct, 57.1)
    assert.equal(frontend.barWidthPct, computeBarWidthPct(16, 16, false))
    assert.equal(frontend.barWidthPct, 100)
    const qa = roleSec.items.find((i) => i.key === 'qa')
    assert.equal(qa.suppressed, true)
    assert.equal(qa.count, null)
    assert.equal(qa.sharePct, null)
    assert.equal(qa.barWidthPct, 0)

    const salarySec = sections.find((s) => s.id === 'salary-dist')
    assert.equal(salarySec.status, 'coarsened')
    assert.equal(salarySec.level, 'coarse')
    assert.ok(salarySec.coarsenedNote.length > 0)
    const under50k = salarySec.items.find((i) => i.key === 'under_50k')
    const midBand = salarySec.items.find((i) => i.key === '50k_120k')
    assert.equal(under50k.count, 12)
    assert.equal(under50k.sharePct, 42.9)
    assert.equal(under50k.barWidthPct, 100)
    assert.equal(midBand.count, 8)
    assert.equal(midBand.sharePct, 28.6)
    assert.equal(midBand.barWidthPct, 66.7)

    const rareSec = sections.find((s) => s.id === 'rare-dist')
    assert.equal(rareSec.status, 'withheld')
    assert.equal(rareSec.presentation, 'bars_and_table')
    assert.ok(rareSec.withheldReason.length > 0)

    const themesSec = sections.find((s) => s.id === 'roles-themes')
    assert.ok(themesSec)
    assert.equal(themesSec.presentation, 'themes')
    assert.equal(themesSec.status, 'published')
    assert.equal(themesSec.asked, 28)
    assert.deepEqual(themesSec.themes, [
      {
        id: 'roles-theme-1',
        title: 'Community hiring',
        summary: 'Senior hiring remains a recurring theme.',
      },
    ])

    // Canonical flat manifest contract (no legacy wrappers)
    assert.equal(manifest.fieldworkWindow, undefined)
    assert.equal(manifest.sample, undefined)
    assert.equal(manifest.disclosure, undefined)
    assert.equal(manifest.reproducibility, undefined)
    assert.equal(manifest.fieldworkStart, '2026-03-01')
    assert.equal(manifest.fieldworkEnd, '2026-04-15')
    assert.equal(manifest.fieldworkLabel, 'March 1 – April 15, 2026')
    assert.equal(manifest.verifiedResponses, 28)
    assert.equal(manifest.excludedCount, 2)
    assert.equal(manifest.excludedNote, 'internal smoke test')
    assert.equal(manifest.recruitment, 'Shared through local meetups and community channels.')
    assert.equal(manifest.kThreshold, 5)
    assert.ok(manifest.aggregateRows > 0)
    assert.ok(manifest.suppressedCells > 0)
    assert.equal(manifest.recordLevelPublished, false)
    assert.equal(manifest.exportCommit, 'abc1234')
    assert.equal(manifest.shuffleSeed, '42')
    assert.equal(manifest.schemaCohorts.length, 1)
    assert.equal(manifest.schemaCohorts[0].label, 'Instrument revision 1')
    assert.equal(manifest.files.length, 7)
    for (const fileEntry of manifest.files) {
      assert.ok(typeof fileEntry.description === 'string' && fileEntry.description.length > 0)
      assert.ok(['CSV', 'JSON', 'Markdown', 'File'].includes(fileEntry.format))
      assert.ok(Number.isInteger(fileEntry.sizeBytes) && fileEntry.sizeBytes > 0)
      assert.equal(fileEntry.bytes, undefined)
    }

    // aggregates.csv stays untouched raw counts with empty strings for suppressed cells
    const aggParsed = parseCsv(readFileSync(join(outDir, 'aggregates.csv'), 'utf8'))
    assert.equal(aggParsed.rows.length, manifest.aggregateRows)
    assert.equal(
      aggParsed.rows.filter((r) => r.suppressed === 'true').length,
      manifest.suppressedCells,
    )
    assert.ok(aggParsed.rows.every((r) => r.sharePct === undefined && r.barWidthPct === undefined))

    // report.md contents
    const reportMd = readFileSync(join(outDir, 'report.md'), 'utf8')
    assert.ok(reportMd.includes('# State of Davao Web 2026'))
    assert.ok(reportMd.includes('March 1 – April 15, 2026'))
    assert.ok(reportMd.includes('Opt-in community survey.'))
    assert.ok(reportMd.includes('## Commitments'))
    assert.ok(reportMd.includes('Community hiring'))
    assert.ok(reportMd.includes('CC BY 4.0'))
    assert.ok(reportMd.includes('`/2026`'))
    assert.ok(reportMd.includes('`/2026/data?version=v1`'))
    assert.ok(!reportMd.includes('/reports/2026'))
    assert.ok(reportMd.includes('/data/2026/v1/manifest.json'))
    assert.ok(reportMd.includes('suppressed'))
    assert.ok(reportMd.includes('Withheld:'))

    // Verify via CLI
    const verifyRun = spawnSync(
      process.execPath,
      ['tools/release.mjs', '--verify', outDir],
      { cwd: repoRoot, encoding: 'utf8' },
    )
    assert.equal(verifyRun.status, 0, `${verifyRun.stdout}\n${verifyRun.stderr}`)

    // Refuses to overwrite without --force
    assert.throws(
      () => packRelease({ publicDir, editorialPath, methodologyPath, outDir, version: 'v1' }),
      /immutable/i,
    )
  })

  it('rejects citations targeting suppressed cells or mismatched counts', () => {
    const suppressedEditorial = join(workspace, 'editorial-suppressed.json')
    writeFileSync(
      suppressedEditorial,
      JSON.stringify(
        makeEditorial({
          citations: [{ question: 'primary_role', value: 'qa', expectedCount: 2 }],
        }),
      ),
      'utf8',
    )
    assert.throws(
      () =>
        packRelease({
          publicDir,
          editorialPath: suppressedEditorial,
          methodologyPath,
          outDir: join(workspace, 'out-bad-1'),
        }),
      /suppressed cell/i,
    )

    const mismatchEditorial = join(workspace, 'editorial-mismatch.json')
    writeFileSync(
      mismatchEditorial,
      JSON.stringify(
        makeEditorial({
          citations: [{ question: 'primary_role', value: 'frontend', expectedCount: 99 }],
        }),
      ),
      'utf8',
    )
    assert.throws(
      () =>
        packRelease({
          publicDir,
          editorialPath: mismatchEditorial,
          methodologyPath,
          outDir: join(workspace, 'out-bad-2'),
        }),
      /does not match aggregates\.csv/i,
    )
  })

  it('rejects PII, raw quotes, markdown blockquotes, and leaked section item counts in editorial.json', () => {
    const cases = [
      ['email', { subtitle: 'Contact me@example.com' }, /email address/i],
      ['phone', { subtitle: 'Text 09171234567' }, /phone number/i],
      ['blockquote', { caveatBanner: '> Someone said this verbatim' }, /blockquote/i],
      ['respondentId', { caveatBanner: 'As r00001 wrote' }, /respondent identifier/i],
      ['rawQuotesKey', { rawQuotes: ['hello'] }, /disallowed raw quote/i],
      [
        'leakedItemCount',
        {
          chapters: [
            {
              id: 'c',
              title: 'C',
              sections: [
                {
                  id: 's',
                  questionKey: 'primary_role',
                  items: [{ key: 'qa', count: 2 }],
                },
              ],
            },
          ],
        },
        /suppressed or missing cell/i,
      ],
    ]

    for (const [label, override, pattern] of cases) {
      const p = join(workspace, `editorial-${label}.json`)
      writeFileSync(p, JSON.stringify(makeEditorial(override)), 'utf8')
      assert.throws(
        () =>
          packRelease({
            publicDir,
            editorialPath: p,
            methodologyPath,
            outDir: join(workspace, `out-bad-${label}`),
          }),
        pattern,
        `expected ${label} to fail validation`,
      )
    }
  })

  it('accepts canonical editorial inputs (lead, optInCaveat, commitments, string takeaways)', () => {
    const editorialPath = join(workspace, 'editorial-canonical.json')
    writeFileSync(
      editorialPath,
      JSON.stringify(
        makeEditorial({
          caveatBanner: undefined,
          optInCaveat: 'Canonical opt-in caveat.',
          communityActions: undefined,
          commitments: [{ title: 'Publish next wave', timeline: 'Q2 2027', detail: 'Open survey annually.' }],
          takeaways: ['Plain string takeaway.'],
          chapters: [
            {
              id: 'roles',
              title: 'Roles',
              lead: 'Canonical chapter lead.',
              sections: [{ id: 'role-dist', questionKey: 'primary_role', summary: 'Role distribution.' }],
            },
          ],
          limitations: ['Non-probability opt-in sample.'],
        }),
      ),
      'utf8',
    )
    const outDir = join(workspace, 'report-canonical-v1')
    const { report } = packRelease({ publicDir, editorialPath, methodologyPath, outDir, version: 'v1' })

    assert.equal(report.optInCaveat, 'Canonical opt-in caveat.')
    assert.deepEqual(report.commitments, [
      { title: 'Publish next wave', timeline: 'Q2 2027', detail: 'Open survey annually.' },
    ])
    assert.deepEqual(report.takeaways, [
      { id: 'takeaway-1', finding: 'Plain string takeaway.', basis: '', action: '' },
    ])
    assert.equal(report.chapters[0].lead, 'Canonical chapter lead.')
    assert.deepEqual(report.limitations, ['Non-probability opt-in sample.'])
    assert.equal(verifyRelease(outDir).ok, true)
  })

  it('fails --verify on tampered sharePct, barWidthPct, recordLevelPublished, or kThreshold', () => {
    const editorialPath = join(workspace, 'editorial-metrics-tamper.json')
    writeFileSync(editorialPath, JSON.stringify(makeEditorial()), 'utf8')
    const outDir = join(workspace, 'editions-metrics-tamper')
    packRelease({ publicDir, editorialPath, methodologyPath, outDir, version: 'v1' })

    const reportPath = join(outDir, 'report.json')
    const report = JSON.parse(readFileSync(reportPath, 'utf8'))
    const frontend = report.chapters[0].sections[0].items.find((i) => i.key === 'frontend')
    frontend.sharePct = 99.9
    frontend.barWidthPct = 42.0
    const qa = report.chapters[0].sections[0].items.find((i) => i.key === 'qa')
    qa.sharePct = 7.1
    qa.barWidthPct = 12.5
    writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')

    const manifestPath = join(outDir, 'manifest.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    manifest.recordLevelPublished = true
    manifest.kThreshold = 0
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8')

    const res = verifyRelease(outDir)
    assert.equal(res.ok, false)
    assert.ok(res.errors.some((e) => /recordLevelPublished must be false/.test(e)))
    assert.ok(res.errors.some((e) => /kThreshold must be a positive integer/.test(e)))
    assert.ok(res.errors.some((e) => /frontend: sharePct 99\.9 does not match expected 57\.1/.test(e)))
    assert.ok(res.errors.some((e) => /frontend: barWidthPct 42 does not match expected 100/.test(e)))
    assert.ok(res.errors.some((e) => /qa: suppressed cell must have sharePct null/.test(e)))
    assert.ok(res.errors.some((e) => /qa: suppressed cell must have barWidthPct 0/.test(e)))
  })

  it('fails --verify on checksum tampering, responses.csv presence, or leaked suppressed counts', () => {
    const editorialPath = join(workspace, 'editorial-verify.json')
    writeFileSync(editorialPath, JSON.stringify(makeEditorial()), 'utf8')
    const outDir = join(workspace, 'editions-tamper')
    packRelease({ publicDir, editorialPath, methodologyPath, outDir, version: 'v1' })

    // Tamper report.json to leak a suppressed count
    const reportPath = join(outDir, 'report.json')
    const report = JSON.parse(readFileSync(reportPath, 'utf8'))
    const qa = report.chapters[0].sections[0].items.find((i) => i.key === 'qa')
    qa.count = 2
    qa.suppressed = false
    writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')

    // Also drop responses.csv into the release directory
    writeFileSync(join(outDir, 'responses.csv'), 'a,b\n1,2\n', 'utf8')

    const res = verifyRelease(outDir)
    assert.equal(res.ok, false)
    assert.ok(res.errors.some((e) => /SHA-256 mismatch.*report\.json/.test(e)))
    assert.ok(res.errors.some((e) => /Forbidden file.*responses\.csv/.test(e)))
    assert.ok(res.errors.some((e) => /qa.*leaked count/i.test(e)), `got: ${res.errors.join(' | ')}`)
  })

  it('fails packing if public/ accidentally contains responses.csv', () => {
    const badPublic = buildExportPublicDir('badpub')
    writeFileSync(join(badPublic, 'responses.csv'), 'a,b\n1,2\n', 'utf8')
    const editorialPath = join(workspace, 'editorial-ok.json')
    writeFileSync(editorialPath, JSON.stringify(makeEditorial()), 'utf8')

    assert.throws(
      () =>
        packRelease({
          publicDir: badPublic,
          editorialPath,
          methodologyPath,
          outDir: join(workspace, 'out-badpub'),
        }),
      /Forbidden record-level/i,
    )
    assert.ok(!existsSync(join(workspace, 'out-badpub')))
  })
})
