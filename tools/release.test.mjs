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

import { packRelease, parseCsv, verifyRelease } from './lib/release.mjs'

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

    // Exact top-level report.json contract
    assert.equal(report.edition, '2026')
    assert.equal(report.version, 'v1')
    assert.equal(report.isSyntheticDemo, false)
    assert.equal(report.verifiedResponses, 28)
    assert.equal(report.k, 5)
    assert.deepEqual(report.license, {
      name: 'CC BY 4.0',
      url: 'https://creativecommons.org/licenses/by/4.0/',
    })

    const sections = report.chapters[0].sections
    const roleSec = sections.find((s) => s.id === 'role-dist')
    assert.equal(roleSec.status, 'published')
    assert.equal(roleSec.level, 'collected')
    assert.equal(roleSec.presentation, 'bars_and_table')
    assert.equal(roleSec.items.find((i) => i.key === 'frontend').count, 16)
    assert.equal(roleSec.items.find((i) => i.key === 'qa').suppressed, true)
    assert.equal(roleSec.items.find((i) => i.key === 'qa').count, null)

    const salarySec = sections.find((s) => s.id === 'salary-dist')
    assert.equal(salarySec.status, 'coarsened')
    assert.equal(salarySec.level, 'coarse')
    assert.equal(salarySec.items.find((i) => i.key === 'under_50k').count, 12)

    const rareSec = sections.find((s) => s.id === 'rare-dist')
    assert.equal(rareSec.status, 'withheld')
    assert.equal(rareSec.presentation, 'withheld')
    assert.ok(rareSec.withheldReason.length > 0)

    // Manifest contract
    assert.equal(manifest.disclosure.aggregateOnly, true)
    assert.equal(manifest.disclosure.complementarySuppression, true)
    assert.equal(manifest.sample.excludedCount, 2)
    assert.equal(manifest.reproducibility.exportCommit, 'abc1234')
    assert.equal(manifest.reproducibility.seed, 42)
    assert.equal(manifest.files.length, 7)

    // report.md contents
    const reportMd = readFileSync(join(outDir, 'report.md'), 'utf8')
    assert.ok(reportMd.includes('# State of Davao Web 2026'))
    assert.ok(reportMd.includes('March 1 – April 15, 2026'))
    assert.ok(reportMd.includes('Opt-in community survey.'))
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
