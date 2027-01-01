import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'

import {
  AGGREGATE_COLUMNS,
  auditAggregates,
  COARSE_MAPS,
  frequencies,
} from './lib/aggregate.mjs'
import {
  anonymise,
  findEmails,
  findStraightlining,
  residualRisk,
  scanFreeText,
} from './lib/disclosure.mjs'
import { auditColumns } from './lib/emit.mjs'
import { forbiddenQueries, openSource, readEdition } from './lib/read.mjs'
import { parseCsv } from './lib/release.mjs'
import {
  buildCodebook,
  buildInstrument,
  detectCohorts,
  NOT_ASKED,
  shapeResponses,
  SUPPRESSED,
} from './lib/shape.mjs'

const workspace = mkdtempSync(join(tmpdir(), 'sodw-export-'))
after(() => rmSync(workspace, { recursive: true, force: true }))

const REVISION = {
  edition: '2026',
  version: '2026.1',
  sections: [
    {
      key: 's',
      title: 'S',
      questions: [
        { key: 'primary_role', type: 'single_choice', title: 'Role', options: [{ key: 'frontend', label: 'Frontend' }] },
        { key: 'age_range', type: 'single_choice', title: 'Age', options: [{ key: '25_34', label: '25-34' }] },
        { key: 'gender_identity', type: 'single_choice', title: 'Gender', options: [{ key: 'man', label: 'Man' }] },
        { key: 'industry', type: 'single_choice', title: 'Industry', options: [{ key: 'it_software', label: 'IT' }] },
        {
          key: 'monthly_salary_php',
          type: 'single_choice',
          title: 'Pay',
          options: [
            { key: 'under_20k', label: 'Under 20k' },
            { key: '20k_35k', label: '20k–35k' },
            { key: '35k_50k', label: '35k–50k' },
            { key: '50k_80k', label: '50k–80k' },
            { key: '80k_120k', label: '80k–120k' },
            { key: '120k_160k', label: '120k–160k' },
          ],
        },
        { key: 'languages', type: 'multi_choice', title: 'Languages', options: [{ key: 'go', label: 'Go' }], allowOther: true },
        {
          key: 'ai_tools',
          type: 'multi_choice',
          title: 'AI Tools',
          options: [
            { key: 'chatgpt', label: 'ChatGPT' },
            { key: 'claude', label: 'Claude' },
          ],
        },
        {
          key: 'frontend_frameworks',
          type: 'matrix',
          title: 'Frameworks',
          rows: [{ key: 'react', label: 'React' }, { key: 'vue', label: 'Vue' }],
          columns: [{ key: 'use_again', label: 'Again' }],
        },
        { key: 'job_satisfaction', type: 'scale', title: 'Satisfaction', scale: { min: 1, max: 5 } },
        { key: 'biggest_challenge', type: 'long_text', title: 'Challenge' },
        { key: 'report_email', type: 'email', role: 'report_email', title: 'Email' },
      ],
    },
  ],
}

/** Later revision: adds `ai_used` and expands `ai_tools` options. */
const REVISION_2 = structuredClone(REVISION)
REVISION_2.version = '2026.2'
REVISION_2.sections[0].questions.push({
  key: 'ai_used',
  type: 'single_choice',
  title: 'AI',
  options: [{ key: 'yes', label: 'Yes' }],
})
REVISION_2.sections[0].questions
  .find((q) => q.key === 'ai_tools')
  .options.push({ key: 'opencode', label: 'OpenCode' })

const canonical = (value) => JSON.stringify(value)
const hashOf = (value) => createHash('sha256').update(canonical(value), 'utf8').digest('hex')

/** A database shaped like the live one, timestamps and subscribers included. */
function makeSourceDb(name, { rows = 12, tamperSnapshot = false, salarySpread = false } = {}) {
  const path = join(workspace, name)
  rmSync(path, { force: true })
  const db = new DatabaseSync(path)
  db.exec(`
    create table responses (id text primary key, edition text, schema_version text, schema_hash text, source text, created text);
    create table answers (id text primary key, response text, edition text, question_key text, row_key text, value_key text, value_text text, value_number real, created text);
    create table report_subscribers (id text primary key, email text, edition text);
    create table schema_snapshots (id text primary key, edition text, version text, hash text, schema text, created text);
  `)

  const hash1 = hashOf(REVISION)
  const hash2 = hashOf(REVISION_2)
  const snap = db.prepare('insert into schema_snapshots values (?,?,?,?,?,?)')
  snap.run('s1', '2026', '2026.1', hash1, canonical(REVISION), '2026-01-01')
  snap.run(
    's2',
    '2026',
    '2026.2',
    hash2,
    tamperSnapshot ? `${canonical(REVISION_2)} ` : canonical(REVISION_2),
    '2026-02-01',
  )

  const insertResponse = db.prepare('insert into responses values (?,?,?,?,?,?)')
  const insertAnswer = db.prepare('insert into answers values (?,?,?,?,?,?,?,?,?)')
  let answerId = 0
  const answer = (response, fields) =>
    insertAnswer.run(
      `a${answerId++}`,
      response,
      '2026',
      fields.question_key,
      fields.row_key ?? '',
      fields.value_key ?? '',
      fields.value_text ?? '',
      fields.value_number ?? null,
      '2026-03-01',
    )

  const spreadSalaries = ['under_20k', '20k_35k', '35k_50k', '50k_80k', '80k_120k']
  for (let i = 0; i < rows; i++) {
    const id = `resp${i}`
    const onRev2 = i % 2 === 1
    insertResponse.run(id, '2026', onRev2 ? '2026.2' : '2026.1', onRev2 ? hash2 : hash1, 'web', `2026-03-0${(i % 9) + 1}`)
    answer(id, { question_key: 'primary_role', value_key: 'frontend' })
    answer(id, { question_key: 'age_range', value_key: '25_34' })
    answer(id, { question_key: 'gender_identity', value_key: 'man' })
    answer(id, { question_key: 'industry', value_key: 'it_software' })
    answer(id, {
      question_key: 'monthly_salary_php',
      value_key: salarySpread ? spreadSalaries[i % spreadSalaries.length] : '50k_80k',
    })
    answer(id, { question_key: 'languages', value_key: 'go' })
    answer(id, { question_key: 'languages', value_key: 'other', value_text: 'Elixir' })
    answer(id, { question_key: 'ai_tools', value_key: 'chatgpt' })
    if (onRev2) answer(id, { question_key: 'ai_tools', value_key: 'opencode' })
    answer(id, { question_key: 'frontend_frameworks', row_key: 'react', value_key: 'use_again' })
    answer(id, { question_key: 'frontend_frameworks', row_key: 'vue', value_key: 'use_again' })
    answer(id, { question_key: 'job_satisfaction', value_number: 4 })
    answer(id, { question_key: 'biggest_challenge', value_text: 'Hiring seniors is hard' })
    if (onRev2) answer(id, { question_key: 'ai_used', value_key: 'yes' })
  }

  db.prepare('insert into report_subscribers values (?,?,?)').run('sub1', 'someone@example.com', '2026')
  db.close()
  return path
}

function read(path) {
  const db = openSource(path)
  try {
    return readEdition(db, '2026')
  } finally {
    db.close()
  }
}

describe('reading', () => {
  it('rejects a database that is not PocketBase survey data', () => {
    const path = join(workspace, 'wrong.db')
    const db = new DatabaseSync(path)
    db.exec('create table nope (a text)')
    db.close()
    assert.throws(() => openSource(path), /no "responses" table/)
  })

  it('drops timestamps and never touches the subscriber list', () => {
    const path = makeSourceDb('a.db')
    const db = openSource(path)
    const source = readEdition(db, '2026')
    db.close()

    assert.deepEqual(forbiddenQueries(db), [])

    for (const response of source.responses) {
      assert.equal(response.created, undefined)
      assert.equal(response.email, undefined)
    }
    const flat = [...source.answers.values()].flat()
    assert.ok(flat.length > 0)
    assert.ok(flat.every((row) => row.created === undefined))
  })

  it('notices a statement that reads the subscriber list', () => {
    const db = openSource(makeSourceDb('a2.db'))
    db.prepare('select email from report_subscribers').all()
    db.close()
    assert.equal(forbiddenQueries(db).length, 1)
  })

  it('rejects a banned column name wherever it appears', () => {
    assert.deepEqual(
      auditColumns([
        { name: 'out.csv', columns: ['id', 'created', 'email', 'primary_role'] },
        { name: 'ok.csv', columns: ['id', 'primary_role'] },
      ]),
      ['out.csv.created', 'out.csv.email'],
    )
  })

  it('reports a snapshot that no longer hashes to its own hash', () => {
    const clean = read(makeSourceDb('b.db'))
    assert.ok(clean.snapshots.every((s) => s.verified))

    const tampered = read(makeSourceDb('c.db', { tamperSnapshot: true }))
    assert.equal(tampered.snapshots.filter((s) => !s.verified).length, 1)
  })
})

describe('shaping & cohorts', () => {
  const source = read(makeSourceDb('d.db'))
  const instrument = buildInstrument(source)
  const { records, freeText } = shapeResponses(source, instrument)

  it('gives a matrix one column per row and never one per column', () => {
    const names = instrument.columns.map((c) => c.name)
    assert.ok(names.includes('frontend_frameworks.react'))
    assert.ok(names.includes('frontend_frameworks.vue'))
    assert.ok(!names.includes('frontend_frameworks.use_again'))
  })

  it('never emits a column for the report email', () => {
    assert.ok(!instrument.columns.some((c) => c.question === 'report_email'))
  })

  it('sorts multi-select keys, so tick order does not survive', () => {
    assert.equal(records[0].languages, 'go;other')
  })

  it('distinguishes a question that did not exist from a skipped one', () => {
    const older = records.filter((r) => r.ai_used === NOT_ASKED)
    const newer = records.filter((r) => r.ai_used === 'yes')
    assert.ok(older.length > 0)
    assert.ok(newer.length > 0)
  })

  it('holds open text and write-ins out of the record', () => {
    assert.equal(records[0].biggest_challenge, 'provided')
    for (const record of records) {
      for (const value of Object.values(record)) {
        assert.ok(!String(value).includes('Hiring seniors'))
        assert.ok(!String(value).includes('Elixir'))
      }
    }
    assert.ok(freeText.some((entry) => entry.question_key === 'biggest_challenge'))
    assert.ok(freeText.some((entry) => entry.question_key === 'languages__other'))
  })

  it('detects mid-field option expansion cohorts accurately', () => {
    const cohorts = detectCohorts(source.snapshots)
    assert.ok(cohorts.ai_tools)
    assert.deepEqual(cohorts.ai_tools.addedOptions, ['opencode'])
    assert.equal(cohorts.ai_tools.cohort, hashOf(REVISION_2))
    assert.deepEqual(cohorts.ai_tools.revisions, [hashOf(REVISION_2)])
    assert.deepEqual(cohorts.ai_tools.earlierRevisions, [hashOf(REVISION)])
    assert.equal(cohorts.primary_role, undefined)
  })

  it('tracks multiple post-change revisions after an option expansion', () => {
    const rev3 = structuredClone(REVISION_2)
    rev3.version = '2026.3'
    rev3.sections[0].questions.push({ key: 'extra_q', type: 'single_choice', title: 'Extra', options: [{ key: 'y', label: 'Y' }] })
    const cohorts = detectCohorts([
      { hash: 'h1', version: '2026.1', schema: REVISION },
      { hash: 'h2', version: '2026.2', schema: REVISION_2 },
      { hash: 'h3', version: '2026.3', schema: rev3 },
    ])
    assert.equal(cohorts.ai_tools.cohort, 'h3')
    assert.deepEqual(cohorts.ai_tools.revisions, ['h2', 'h3'])
    assert.deepEqual(cohorts.ai_tools.earlierRevisions, ['h1'])
  })

  it('includes scale bounds in codebook', () => {
    const book = buildCodebook(source.snapshots)
    assert.deepEqual(book.job_satisfaction.scale, { min: 1, max: 5 })
  })
})

describe('hardened aggregation & suppression', () => {
  it('masks zero-count schema options identically to small counts and sorts suppressed alphabetically', () => {
    const columns = [{ name: 'role', question: 'role', type: 'single_choice', row: null }]
    const codebook = {
      role: {
        type: 'single_choice',
        options: { zeta: 'Zeta', alpha: 'Alpha', mid: 'Mid', big: 'Big' },
      },
    }
    const records = [
      ...Array.from({ length: 12 }, () => ({ role: 'big' })),
      ...Array.from({ length: 2 }, () => ({ role: 'zeta' })),
      // alpha = 0, mid = 0
    ]
    const rows = frequencies(records, columns, { k: 5, codebook })
    const big = rows.find((r) => r.value === 'big')
    const suppressed = rows.filter((r) => r.suppressed === 'true')

    // Complementary suppression suppresses big? Wait: hiddenTotal = 14 - 12 = 2 < 5!
    // So big is also suppressed so attacker cannot deduce zeta = 2.
    assert.equal(big.suppressed, 'true')
    assert.equal(big.count, '')
    assert.equal(suppressed.length, 4)
    assert.deepEqual(
      suppressed.map((r) => r.value),
      ['alpha', 'big', 'mid', 'zeta'],
    )
    assert.deepEqual(auditAggregates(rows, { k: 5 }), [])
  })

  it('applies complementary suppression when exactly 1 cell is suppressed or 0 < hiddenTotal < k', () => {
    const columns = [{ name: 'choice', question: 'choice', type: 'single_choice', row: null }]
    const codebook = {
      choice: {
        type: 'single_choice',
        options: { a: 'A', b: 'B', c: 'C', d: 'D' },
      },
    }

    // a=20, b=10, c=2, d=0 -> hiddenTotal = 2 < 5 -> b must be suppressed too!
    const records = [
      ...Array.from({ length: 20 }, () => ({ choice: 'a' })),
      ...Array.from({ length: 10 }, () => ({ choice: 'b' })),
      ...Array.from({ length: 2 }, () => ({ choice: 'c' })),
    ]
    const rows = frequencies(records, columns, { k: 5, codebook })
    const byVal = Object.fromEntries(rows.map((r) => [r.value, r]))
    assert.equal(byVal.a.suppressed, 'false')
    assert.equal(byVal.a.count, 20)
    assert.equal(byVal.b.suppressed, 'true')
    assert.equal(byVal.b.count, '')
    assert.equal(byVal.c.suppressed, 'true')
    assert.equal(byVal.d.suppressed, 'true')

    // Single suppressed row (a=20, b=10, c=0, no d): c suppressed -> b suppressed too!
    const cb3 = { choice: { type: 'single_choice', options: { a: 'A', b: 'B', c: 'C' } } }
    const rec3 = [
      ...Array.from({ length: 20 }, () => ({ choice: 'a' })),
      ...Array.from({ length: 10 }, () => ({ choice: 'b' })),
    ]
    const rows3 = frequencies(rec3, columns, { k: 5, codebook: cb3 })
    const byVal3 = Object.fromEntries(rows3.map((r) => [r.value, r]))
    assert.equal(byVal3.a.suppressed, 'false')
    assert.equal(byVal3.b.suppressed, 'true')
    assert.equal(byVal3.c.suppressed, 'true')
  })

  it('suppresses skipped when present and < k', () => {
    const columns = [{ name: 'choice', question: 'choice', type: 'single_choice', row: null }]
    const codebook = { choice: { type: 'single_choice', options: { a: 'A', b: 'B' } } }
    const records = [
      ...Array.from({ length: 15 }, () => ({ choice: 'a' })),
      ...Array.from({ length: 10 }, () => ({ choice: 'b' })),
      { choice: '' },
    ]
    const rows = frequencies(records, columns, { k: 5, codebook })
    const byVal = Object.fromEntries(rows.map((r) => [r.value, r]))
    assert.equal(byVal['(skipped)'].suppressed, 'true')
    assert.equal(byVal['(skipped)'].count, '')
    // Complementary suppression hides smallest visible row (b)
    assert.equal(byVal.b.suppressed, 'true')
    assert.equal(byVal.a.suppressed, 'false')
  })

  it('allows two zero-count suppressed rows without nuking visible rows when hiddenTotal === 0', () => {
    const columns = [{ name: 'choice', question: 'choice', type: 'single_choice', row: null }]
    const codebook = {
      choice: { type: 'single_choice', options: { a: 'A', b: 'B', c: 'C', d: 'D' } },
    }
    const records = [
      ...Array.from({ length: 15 }, () => ({ choice: 'a' })),
      ...Array.from({ length: 10 }, () => ({ choice: 'b' })),
    ]
    const rows = frequencies(records, columns, { k: 5, codebook })
    const byVal = Object.fromEntries(rows.map((r) => [r.value, r]))
    assert.equal(byVal.a.suppressed, 'false')
    assert.equal(byVal.b.suppressed, 'false')
    assert.equal(byVal.c.suppressed, 'true')
    assert.equal(byVal.d.suppressed, 'true')
  })

  it('suppresses all rows when asked < k', () => {
    const columns = [{ name: 'choice', question: 'choice', type: 'multi_choice', row: null }]
    const codebook = { choice: { type: 'multi_choice', options: { a: 'A', b: 'B' } } }
    const records = Array.from({ length: 4 }, () => ({ choice: 'a' }))
    const rows = frequencies(records, columns, { k: 5, codebook })
    assert.ok(rows.every((r) => r.suppressed === 'true' && r.count === ''))
  })

  it('emits coarse rollup when collected level has zero publishable non-skipped cells', () => {
    const columns = [{ name: 'monthly_salary_php', question: 'monthly_salary_php', type: 'single_choice', row: null }]
    const codebook = {
      monthly_salary_php: {
        type: 'single_choice',
        options: Object.fromEntries(Object.keys(COARSE_MAPS.monthly_salary_php).map((k) => [k, k])),
      },
    }
    // 4 each in under_20k, 20k_35k, 35k_50k -> collected all < 5, coarse under_50k = 12 >= 5!
    const records = [
      ...Array.from({ length: 4 }, () => ({ monthly_salary_php: 'under_20k' })),
      ...Array.from({ length: 4 }, () => ({ monthly_salary_php: '20k_35k' })),
      ...Array.from({ length: 4 }, () => ({ monthly_salary_php: '35k_50k' })),
      ...Array.from({ length: 4 }, () => ({ monthly_salary_php: '50k_80k' })),
      ...Array.from({ length: 4 }, () => ({ monthly_salary_php: '80k_120k' })),
    ]
    const rows = frequencies(records, columns, { k: 5, codebook })
    const collected = rows.filter((r) => r.level === 'collected')
    const coarse = rows.filter((r) => r.level === 'coarse')

    assert.ok(collected.every((r) => r.suppressed === 'true'))
    assert.ok(coarse.length > 0)
    assert.equal(coarse.find((r) => r.value === 'under_50k').count, 12)
    assert.equal(coarse.find((r) => r.value === '50k_120k').count, 8)
    assert.deepEqual(auditAggregates(rows, { k: 5 }), [])
  })

  it('does not apply remainder complementary suppression to multi_choice', () => {
    const columns = [{ name: 'langs', question: 'langs', type: 'multi_choice', row: null }]
    const codebook = { langs: { type: 'multi_choice', options: { go: 'Go', rust: 'Rust', zig: 'Zig' } } }
    const records = [
      ...Array.from({ length: 10 }, () => ({ langs: 'go;rust' })),
      ...Array.from({ length: 2 }, () => ({ langs: 'go;rust;zig' })),
    ]
    const rows = frequencies(records, columns, { k: 5, codebook })
    const byVal = Object.fromEntries(rows.map((r) => [r.value, r]))
    assert.equal(byVal.go.suppressed, 'false')
    assert.equal(byVal.rust.suppressed, 'false')
    assert.equal(byVal.zig.suppressed, 'true')
  })

  it('computes mid-field cohort rows restricted to post-change revisions and withholds when asked < k', () => {
    const columns = [{ name: 'ai_tools', question: 'ai_tools', type: 'multi_choice', row: null }]
    const codebook = { ai_tools: { type: 'multi_choice', options: { chatgpt: 'ChatGPT', opencode: 'OpenCode' } } }
    const cohorts = {
      ai_tools: { cohort: 'h2', revisions: ['h2'], earlierRevisions: ['h1'], addedOptions: ['opencode'], note: 'expanded' },
    }
    const records = [
      ...Array.from({ length: 6 }, () => ({ schema_hash: 'h1', ai_tools: 'chatgpt' })),
      ...Array.from({ length: 6 }, () => ({ schema_hash: 'h2', ai_tools: 'chatgpt;opencode' })),
    ]
    const rows = frequencies(records, columns, { k: 5, codebook, cohorts })
    const cohortOpenCode = rows.find((r) => r.cohort === 'h2' && r.value === 'opencode')
    assert.equal(cohortOpenCode.asked, 6)
    assert.equal(cohortOpenCode.count, 6)
    assert.equal(cohortOpenCode.suppressed, 'false')

    // Small cohort (asked = 3 < 5) withheld cleanly
    const smallRecords = [
      ...Array.from({ length: 6 }, () => ({ schema_hash: 'h1', ai_tools: 'chatgpt' })),
      ...Array.from({ length: 3 }, () => ({ schema_hash: 'h2', ai_tools: 'chatgpt;opencode' })),
    ]
    const smallRows = frequencies(smallRecords, columns, { k: 5, codebook, cohorts })
    const smallCohort = smallRows.filter((r) => r.cohort === 'h2')
    assert.ok(smallCohort.length > 0)
    assert.ok(smallCohort.every((r) => r.suppressed === 'true' && r.count === ''))
  })
})

describe('disclosure control (internal audit)', () => {
  const base = {
    age_range: '25_34',
    gender_identity: 'man',
    primary_role: 'frontend',
    experience_years: '3_5',
    company_size: '11_50',
    industry: 'it_software',
    employer_location: 'davao',
    location: 'davao_city',
    monthly_salary_php: '50k_80k',
  }

  it('leaves a large uniform cohort untouched', () => {
    const records = Array.from({ length: 20 }, () => ({ ...base }))
    const out = anonymise(records, { k: 5 })
    assert.equal(out.steps.length, 0)
    assert.equal(out.records[0].industry, 'it_software')
  })

  it('generalises the cheapest column first, and only as far as it must', () => {
    const records = [
      ...Array.from({ length: 4 }, () => ({ ...base, industry: 'it_software' })),
      ...Array.from({ length: 4 }, () => ({ ...base, industry: 'bpo' })),
    ]
    const out = anonymise(records, { k: 5 })
    assert.deepEqual(out.steps.map((s) => s.column), ['industry'])
    assert.ok(out.records.every((r) => r.industry === 'software'))
    assert.ok(out.records.every((r) => r.age_range === '25_34'))
    assert.equal(out.locallySuppressed, 0)
  })

  it('suppresses one outlier rather than bucketing every column for everyone', () => {
    const records = [
      ...Array.from({ length: 20 }, () => ({ ...base })),
      { ...base, gender_identity: 'nonbinary', primary_role: 'manager', age_range: '55_plus' },
    ]
    const out = anonymise(records, { k: 5 })
    assert.equal(out.locallySuppressed, 1)
    assert.equal(out.records.filter((r) => r.gender_identity === SUPPRESSED).length, 1)
    assert.equal(out.residualClassesBelowK, 0)
    const risk = residualRisk(out.records, { quasiIdentifiers: out.quasiIdentifiers, k: 5 })
    assert.equal(risk.classesBelowK, 0)
  })
})

describe('scans', () => {
  it('flags open text that names or locates its author', () => {
    const flags = scanFreeText([
      { question_key: 'q', text: 'Reach me at me@example.com' },
      { question_key: 'q', text: 'See https://example.com/me' },
      { question_key: 'q', text: 'Call 09171234567' },
      { question_key: 'q', text: 'I work with Juan Dela Cruz' },
      { question_key: 'q', text: 'hiring juniors is hard right now' },
    ])
    assert.equal(flags.length, 4)
    assert.deepEqual(flags[0].reasons, ['email address'])
  })

  it('finds an email address anywhere in a record', () => {
    assert.equal(findEmails([{ a: 'ok' }, { b: 'x@y.co' }]).length, 1)
    assert.equal(findEmails([{ a: 'ok' }]).length, 0)
  })

  it('counts a grid answered straight down', () => {
    const columns = [
      { name: 'm.a', type: 'matrix' },
      { name: 'm.b', type: 'matrix' },
      { name: 'm.c', type: 'matrix' },
    ]
    const out = findStraightlining(
      [
        { 'm.a': 'x', 'm.b': 'x', 'm.c': 'x' },
        { 'm.a': 'x', 'm.b': 'y', 'm.c': 'x' },
        { 'm.a': 'x', 'm.b': '', 'm.c': 'x' },
      ],
      columns,
    )
    assert.deepEqual(out, { checked: 2, straightlined: 1 })
  })
})

describe('end to end (aggregate-only contract)', () => {
  it('emits strictly aggregate-only public outputs, metadata, cohorts, and coarse rollups', () => {
    const dbPath = makeSourceDb('e2e.db', { rows: 30, salarySpread: true })
    const out = join(workspace, 'out')
    const run = spawnSync(
      process.execPath,
      [
        'tools/export.mjs',
        '--db', dbPath,
        '--edition', '2026',
        '--out', out,
        '--k', '5',
        '--seed', '7',
        '--excluded-count', '3',
        '--excluded-note', 'owner smoke tests',
      ],
      { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' },
    )

    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)

    // NEVER emit individual records publicly or in unsafe/
    assert.ok(!existsSync(join(out, 'public', 'responses.csv')))
    assert.ok(!existsSync(join(out, 'unsafe', 'responses.csv')))
    assert.ok(!existsSync(join(out, 'public', 'freetext.csv')))

    // Internal and review remain strictly non-public
    assert.ok(readFileSync(join(out, 'internal', 'responses.csv'), 'utf8').startsWith('id,schema_hash,'))
    assert.ok(readFileSync(join(out, 'internal', 'freetext.csv'), 'utf8').includes('r00001,'))
    const freetext = readFileSync(join(out, 'review', 'freetext.csv'), 'utf8')
    assert.ok(freetext.includes('Hiring seniors'))
    assert.ok(!freetext.includes('r00001'))
    assert.equal(readFileSync(join(out, 'review', 'freetext.csv')).subarray(0, 3).toString('hex'), 'efbbbf')

    // Aggregates CSV contract
    const aggregatesRaw = readFileSync(join(out, 'public', 'aggregates.csv'), 'utf8')
    assert.notEqual(readFileSync(join(out, 'public', 'aggregates.csv')).subarray(0, 3).toString('hex'), 'efbbbf')
    const { columns, rows } = parseCsv(aggregatesRaw)
    assert.deepEqual(columns, AGGREGATE_COLUMNS)
    assert.deepEqual(auditAggregates(rows, { k: 5 }), [])

    // Cohort row for ai_tools post-change revision
    const rev2Hash = hashOf(REVISION_2)
    const cohortRow = rows.find((r) => r.question === 'ai_tools' && r.cohort === rev2Hash && r.value === 'opencode')
    assert.ok(cohortRow)
    assert.equal(cohortRow.asked, '15')
    assert.equal(cohortRow.count, '15')
    assert.equal(cohortRow.suppressed, 'false')

    // Export metadata JSON
    const meta = JSON.parse(readFileSync(join(out, 'public', 'export-meta.json'), 'utf8'))
    assert.equal(meta.edition, '2026')
    assert.equal(meta.k, 5)
    assert.equal(meta.seed, 7)
    assert.equal(meta.verifiedResponses, 30)
    assert.equal(meta.excludedCount, 3)
    assert.equal(meta.excludedNote, 'owner smoke tests')
    assert.equal(meta.schemaHashes.length, 2)
    assert.ok(meta.cohorts.ai_tools)

    // Public disclosure summary
    const pubDisclosure = readFileSync(join(out, 'public', 'disclosure.md'), 'utf8')
    assert.ok(pubDisclosure.includes('aggregate-only'))
    assert.ok(pubDisclosure.includes('owner smoke tests'))
    assert.ok(!pubDisclosure.includes('someone@example.com'))
    assert.ok(!pubDisclosure.includes('Hiring seniors'))

    // Public README mentions CC BY 4.0 and zero record-level release
    const pubReadme = readFileSync(join(out, 'public', 'README.md'), 'utf8')
    assert.ok(pubReadme.includes('CC BY 4.0'))
    assert.ok(pubReadme.includes('https://creativecommons.org/licenses/by/4.0/'))
    assert.ok(!pubReadme.includes('pd.read_csv("responses.csv")'))

    // Codebook records cohorts & sentinels
    const codebook = JSON.parse(readFileSync(join(out, 'public', 'codebook.json'), 'utf8'))
    assert.ok(codebook.cohorts.ai_tools)
    assert.equal(codebook.columns.find((c) => c.name === 'job_satisfaction').numeric, true)
    assert.deepEqual(codebook.columns.find((c) => c.name === 'ai_used').sentinels, ['NOT_ASKED'])

    // Internal audit report
    const report = readFileSync(join(out, 'disclosure-report.md'), 'utf8')
    assert.ok(report.includes('internal audit'))
    assert.ok(report.includes('owner smoke tests'))
    assert.ok(!report.includes('someone@example.com'))
  })

  it('succeeds on tiny sample (n=3) with all aggregate cells suppressed and zero record-level leak', () => {
    const dbPath = makeSourceDb('tiny.db', { rows: 3 })
    const out = join(workspace, 'out-tiny')
    const run = spawnSync(
      process.execPath,
      ['tools/export.mjs', '--db', dbPath, '--out', out, '--k', '5', '--seed', '7'],
      { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' },
    )
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
    assert.ok(!existsSync(join(out, 'public', 'responses.csv')))
    assert.ok(!existsSync(join(out, 'unsafe', 'responses.csv')))
    const { rows } = parseCsv(readFileSync(join(out, 'public', 'aggregates.csv'), 'utf8'))
    assert.ok(rows.length > 0)
    assert.ok(rows.every((r) => r.suppressed === 'true' && r.count === ''))
  })

  it('fails when a schema snapshot hash does not match its content', () => {
    const dbPath = makeSourceDb('tampered.db', { rows: 10, tamperSnapshot: true })
    const out = join(workspace, 'out-tampered')
    const run = spawnSync(
      process.execPath,
      ['tools/export.mjs', '--db', dbPath, '--out', out, '--k', '5', '--seed', '7'],
      { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' },
    )
    assert.equal(run.status, 1)
    assert.match(run.stdout, /FAIL every schema snapshot re-hashes/)
  })
})
