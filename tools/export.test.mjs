import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { after, describe, it } from 'node:test'

import {
  anonymise,
  findEmails,
  findStraightlining,
  residualRisk,
  scanFreeText,
} from './lib/disclosure.mjs'
import { auditColumns } from './lib/emit.mjs'
import { forbiddenQueries, openSource, readEdition } from './lib/read.mjs'
import { buildInstrument, NOT_ASKED, shapeResponses, SUPPRESSED } from './lib/shape.mjs'

const workspace = mkdtempSync(join(tmpdir(), 'sodw-export-'))
after(() => rmSync(workspace, { recursive: true, force: true }))

const REVISION = {
  edition: '2026',
  version: '2026.2',
  sections: [
    {
      key: 's',
      title: 'S',
      questions: [
        { key: 'primary_role', type: 'single_choice', title: 'Role', options: [{ key: 'frontend', label: 'Frontend' }] },
        { key: 'age_range', type: 'single_choice', title: 'Age', options: [{ key: '25_34', label: '25-34' }] },
        { key: 'gender_identity', type: 'single_choice', title: 'Gender', options: [{ key: 'man', label: 'Man' }] },
        { key: 'industry', type: 'single_choice', title: 'Industry', options: [{ key: 'it_software', label: 'IT' }] },
        { key: 'monthly_salary_php', type: 'single_choice', title: 'Pay', options: [{ key: '50k_80k', label: '50-80k' }] },
        { key: 'languages', type: 'multi_choice', title: 'Languages', options: [{ key: 'go', label: 'Go' }], allowOther: true },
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

/** The later revision, which added a question the earlier one did not ask. */
const REVISION_2 = structuredClone(REVISION)
REVISION_2.sections[0].questions.push({
  key: 'ai_used',
  type: 'single_choice',
  title: 'AI',
  options: [{ key: 'yes', label: 'Yes' }],
})

const canonical = (value) => JSON.stringify(value)
const hashOf = (value) => createHash('sha256').update(canonical(value), 'utf8').digest('hex')

/** A database shaped like the live one, timestamps and subscribers included. */
function makeSourceDb(name, { rows = 12, tamperSnapshot = false } = {}) {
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

  for (let i = 0; i < rows; i++) {
    const id = `resp${i}`
    // Half on each revision, so NOT_ASKED has something to describe.
    insertResponse.run(id, '2026', '2026.1', i % 2 ? hash2 : hash1, 'web', `2026-03-0${(i % 9) + 1}`)
    answer(id, { question_key: 'primary_role', value_key: 'frontend' })
    answer(id, { question_key: 'age_range', value_key: '25_34' })
    answer(id, { question_key: 'gender_identity', value_key: 'man' })
    answer(id, { question_key: 'industry', value_key: 'it_software' })
    answer(id, { question_key: 'monthly_salary_php', value_key: '50k_80k' })
    answer(id, { question_key: 'languages', value_key: 'go' })
    answer(id, { question_key: 'languages', value_key: 'other', value_text: 'Elixir' })
    answer(id, { question_key: 'frontend_frameworks', row_key: 'react', value_key: 'use_again' })
    answer(id, { question_key: 'frontend_frameworks', row_key: 'vue', value_key: 'use_again' })
    answer(id, { question_key: 'job_satisfaction', value_number: 4 })
    answer(id, { question_key: 'biggest_challenge', value_text: 'Hiring seniors is hard' })
    if (i % 2) answer(id, { question_key: 'ai_used', value_key: 'yes' })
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

    // Asserted against what actually ran, not against intent: this is the
    // check that survives someone adding a query without reading the rules.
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

describe('shaping', () => {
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
})

describe('disclosure control', () => {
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
    // Two industries, four people each: bucketing industry alone reaches k=5.
    const records = [
      ...Array.from({ length: 4 }, () => ({ ...base, industry: 'it_software' })),
      ...Array.from({ length: 4 }, () => ({ ...base, industry: 'bpo' })),
    ]
    const out = anonymise(records, { k: 5 })
    assert.deepEqual(
      out.steps.map((s) => s.column),
      ['industry'],
    )
    assert.ok(out.records.every((r) => r.industry === 'software'))
    // Everything downstream in the order is untouched.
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
    // The cohort keeps its detail: protecting one person must not cost the
    // other twenty their industry, age and role.
    assert.ok(out.records.filter((r) => r.industry === 'it_software').length === 20)

    // The rest of the outlier's answers survive; only the identifying keys go,
    // and a row with no quasi-identifiers left is not a class below k.
    assert.equal(out.residualClassesBelowK, 0)
    const risk = residualRisk(out.records, { quasiIdentifiers: out.quasiIdentifiers, k: 5 })
    assert.equal(risk.classesBelowK, 0)
  })

  it('does not generalise a column that cannot help', () => {
    // Rare on gender alone. Bucketing industry or employer location changes
    // nothing, so neither should be touched.
    const records = [
      ...Array.from({ length: 20 }, () => ({ ...base })),
      ...Array.from({ length: 3 }, () => ({ ...base, gender_identity: 'nonbinary' })),
    ]
    const out = anonymise(records, { k: 5, maxSuppressionRate: 0 })
    assert.ok(!out.steps.some((step) => step.column === 'industry'))
    assert.ok(out.records.every((r) => r.employer_location === 'davao'))
  })

  it('counts unique records across every column, not just the declared keys', () => {
    // Identical on every quasi-identifier, unique on a multi-select. This is
    // the exposure k-anonymity does not see.
    const records = Array.from({ length: 6 }, (_, i) => ({ ...base, languages: `lang${i}` }))
    const out = anonymise(records, { k: 5 })
    const risk = residualRisk(out.records, { quasiIdentifiers: out.quasiIdentifiers, k: 5 })
    assert.equal(risk.classesBelowK, 0)
    assert.equal(risk.uniqueRecords, 6)
  })

  it('reports a class where everyone shares the sensitive value', () => {
    const records = Array.from({ length: 6 }, () => ({ ...base }))
    const risk = residualRisk(records, {
      quasiIdentifiers: ['age_range', 'primary_role'],
      k: 5,
    })
    assert.equal(risk.homogeneousClasses, 1)
    assert.equal(risk.homogeneousRows, 6)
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

describe('end to end', () => {
  it('writes both extracts and passes its own checks', () => {
    const dbPath = makeSourceDb('e2e.db', { rows: 30 })
    const out = join(workspace, 'out')
    const run = spawnSync(
      process.execPath,
      ['tools/export.mjs', '--db', dbPath, '--edition', '2026', '--out', out, '--k', '5', '--seed', '7'],
      { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' },
    )

    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)

    // The undamaged copy exists and keeps what public/ throws away.
    const internal = readFileSync(join(out, 'internal', 'responses.csv'), 'utf8')
    assert.ok(internal.startsWith('id,schema_hash,'))
    assert.ok(readFileSync(join(out, 'internal', 'freetext.csv'), 'utf8').includes('r00001,'))

    const csv = readFileSync(join(out, 'public', 'responses.csv'), 'utf8')
    assert.ok(!csv.includes('someone@example.com'))
    assert.ok(!csv.includes('Hiring seniors'))
    assert.ok(!csv.includes('Elixir'))
    assert.ok(csv.includes('frontend_frameworks.react'))

    // Open text is never in public/: it is the one part that can only be
    // cleared by reading it.
    assert.ok(!existsSync(join(out, 'public', 'freetext.csv')))
    const freetext = readFileSync(join(out, 'review', 'freetext.csv'), 'utf8')
    assert.ok(freetext.includes('Hiring seniors'))
    assert.ok(!freetext.includes('r00001'))

    const aggregates = readFileSync(join(out, 'public', 'aggregates.csv'), 'utf8')
    assert.ok(aggregates.startsWith('question,row,value,count,suppressed,asked,not_asked'))
    assert.ok(aggregates.includes('primary_role,,frontend,30,false,30,0'))
    // A question only half the sample was asked keeps its own denominator.
    assert.ok(aggregates.includes('ai_used,,yes,15,false,15,15'))

    // Every cell of `count` parses as a number or is empty. A word here types
    // the column as text, and pandas then concatenates on .sum() rather than
    // raising — a wrong total with no error is the worst outcome available.
    const [header, ...lines] = aggregates.trim().split('\n')
    const countAt = header.split(',').indexOf('count')
    for (const line of lines) {
      const cell = line.split(',')[countAt]
      assert.ok(cell === '' || /^\d+$/.test(cell), `non-numeric count: ${cell}`)
    }

    // Only the file a person opens carries a byte-order mark.
    assert.equal(readFileSync(join(out, 'review', 'freetext.csv')).subarray(0, 3).toString('hex'), 'efbbbf')
    assert.notEqual(readFileSync(join(out, 'public', 'aggregates.csv')).subarray(0, 3).toString('hex'), 'efbbbf')

    const codebook = JSON.parse(readFileSync(join(out, 'public', 'codebook.json'), 'utf8'))
    const scale = codebook.columns.find((c) => c.name === 'job_satisfaction')
    assert.equal(scale.numeric, true)
    assert.deepEqual(scale.sentinels, [])
    // Reported from what is in the file, not from what the type allows.
    assert.deepEqual(
      codebook.columns.find((c) => c.name === 'ai_used').sentinels,
      ['NOT_ASKED'],
    )

    const report = readFileSync(join(out, 'disclosure-report.md'), 'utf8')
    assert.ok(report.includes('k-anonymity'))
    assert.ok(report.includes('Residual risk'))
    assert.ok(!report.includes('someone@example.com'))
  })

  it('holds the record-level table back rather than publish it unsafely', () => {
    // Three responses cannot form a class of five however they are generalised.
    const dbPath = makeSourceDb('tiny.db', { rows: 3 })
    const out = join(workspace, 'out-tiny')
    const run = spawnSync(
      process.execPath,
      ['tools/export.mjs', '--db', dbPath, '--out', out, '--k', '5', '--seed', '7'],
      { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' },
    )
    assert.equal(run.status, 1)
    assert.match(run.stderr, /not publishable/)
    assert.ok(existsSync(join(out, 'unsafe', 'responses.csv')))
    assert.ok(!existsSync(join(out, 'public', 'responses.csv')))
    // The safe half is still produced: a failed run must leave something
    // usable, or the next person reaches for --allow-unsafe.
    assert.ok(existsSync(join(out, 'public', 'aggregates.csv')))
  })

  it('keeps a dropped column out of the record table but not the counts', () => {
    const dbPath = makeSourceDb('drop.db', { rows: 30 })
    const out = join(workspace, 'out-drop')
    const run = spawnSync(
      process.execPath,
      ['tools/export.mjs', '--db', dbPath, '--out', out, '--seed', '7', '--drop', 'languages'],
      { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' },
    )
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
    assert.ok(!readFileSync(join(out, 'public', 'responses.csv'), 'utf8').includes('languages'))
    assert.ok(readFileSync(join(out, 'public', 'aggregates.csv'), 'utf8').includes('languages,,go'))
  })
})
