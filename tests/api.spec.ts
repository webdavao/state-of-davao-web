import { createHash } from 'node:crypto'

import { expect, test } from '@playwright/test'

import { BACKEND_URL, EDITION, answersFor, openDb } from './lib/backend'

// Assertions are on error `code` values, never messages: PocketBase capitalises
// messages and appends a period.

interface Question {
  key: string
  type: string
  required: boolean
  options?: { key: string; label: string }[]
  rows?: { key: string }[]
  columns?: { key: string }[]
  scale?: { min: number; max: number }
  showWhen?: { question: string; equals?: string | string[]; notEquals?: string | string[] }
  minSelect?: number
  maxSelect?: number
  role?: string
}

let questions: Question[]
let schemaJson: string

test.beforeAll(async ({ request }) => {
  const schema = await (await request.get(`${BACKEND_URL}/api/survey/schema/${EDITION}`)).json()
  schemaJson = JSON.stringify(schema)
  questions = schema.sections.flatMap((s: { questions: Question[] }) => s.questions)
})

const byKey = (key: string) => questions.find((q) => q.key === key)!

/** JSON with keys sorted, mirroring how the hook canonicalises before hashing. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  const object = value as Record<string, unknown>
  const pairs = Object.keys(object)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(object[k])}`)
  return `{${pairs.join(',')}}`
}

/** Rebuilt independently of the backend, not read back from the database. */
function revisionHash(): string {
  // This suite runs against a copy forced to "open", which must not read as a
  // different revision.
  const { status: _status, ...instrument } = JSON.parse(schemaJson)
  return createHash('sha256').update(canonical(instrument)).digest('hex')
}

/**
 * Mirrors the hook, asymmetry included. Questions are visited in schema order
 * and every gate precedes what it gates, so a partial payload is enough.
 */
function gateOpen(q: Question, answers: Record<string, unknown>): boolean {
  if (!q.showWhen) return true
  const value = answers[q.showWhen.question]
  const matches = (target: string | string[]) =>
    typeof value === 'string' && (Array.isArray(target) ? target : [target]).includes(value)
  if (q.showWhen.notEquals !== undefined) return !matches(q.showWhen.notEquals)
  if (q.showWhen.equals !== undefined) return matches(q.showWhen.equals)
  return true
}

/** A complete, valid payload: everything the instrument would actually ask. */
function valid(): Record<string, unknown> {
  // The `equals` gates are answered "no" up front, so what they gate is
  // evaluated against the final answer and stays out.
  const a: Record<string, unknown> = { ai_used: 'no', hiring_involvement: 'no' }
  for (const q of questions) {
    if (q.key in a) continue
    if (!gateOpen(q, a)) continue
    if (q.type === 'boolean') a[q.key] = true
    else if (q.type === 'single_choice') a[q.key] = q.options![0].key
    else if (q.type === 'multi_choice') {
      let n = Math.max(2, q.minSelect ?? 0)
      if (q.maxSelect) n = Math.min(n, q.maxSelect)
      a[q.key] = q.options!.slice(0, n).map((o) => o.key)
    } else if (q.type === 'scale') a[q.key] = q.scale!.max
    else if (q.type === 'text' || q.type === 'long_text') a[q.key] = `sample ${q.key}`
    else if (q.type === 'matrix') {
      a[q.key] = Object.fromEntries(q.rows!.map((r) => [r.key, q.columns![0].key]))
    } else if (q.type === 'email') a[q.key] = 'Nate@Example.COM'
  }
  return a
}

test.describe('submit', () => {
  test('stores a valid submission in the shape analysis expects', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: valid() },
    })
    expect(res.status()).toBe(200)
    const body = await res.json()

    const rows = answersFor(body.id)
    expect(rows).toHaveLength(body.answers)
    // One row per matrix row and per selected option.
    expect(answersFor(body.id, 'frontend_frameworks')).toHaveLength(6)
    expect(answersFor(body.id, 'languages')).toHaveLength(2)
    expect(answersFor(body.id, 'job_satisfaction')[0].value_number).toBe(5)
    expect(answersFor(body.id, 'hiring_challenge')).toHaveLength(0)
  })

  test('keeps the report email away from the answers', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: valid() },
    })
    const body = await res.json()
    expect(answersFor(body.id, 'report_email')).toHaveLength(0)

    const db = openDb()
    const subs = db.all<{ email: string; edition: string }>(
      'select email, edition from report_subscribers',
    )
    expect(subs.some((s) => s.email === 'nate@example.com' && s.edition === EDITION)).toBe(true)

    const subCols = db.all<{ name: string }>('PRAGMA table_info(report_subscribers)')
    expect(subCols.map((c) => c.name)).not.toContain('response')
    // A `created` here would sit within milliseconds of the response's own,
    // making a nearest-match join a re-identification.
    expect(subCols.map((c) => c.name)).not.toContain('created')
    const respCols = db
      .all<{ name: string }>('PRAGMA table_info(responses)')
      .map((c) => c.name)
    for (const pii of ['ip', 'user_agent', 'email', 'user']) expect(respCols).not.toContain(pii)
    db.close()
  })

  test('the request log keeps no IP to line a response up against', () => {
    const db = openDb()
    // Stored as a blob, so cast rather than reading a Uint8Array back.
    const raw = db.one<{ value: string }>(
      "select cast(value as text) as value from _params where id = 'settings'",
    ).value
    db.close()

    // On its defaults the request log holds a client IP for five days, which
    // joins to responses.created on one submit.
    const { logs } = JSON.parse(raw)
    expect(logs.logIP).toBe(false)
    expect(logs.maxDays).toBeLessThanOrEqual(2)
  })

  test('accepts a repeat email without erroring', async ({ request }) => {
    const db = openDb()
    const before = db.one<{ n: number }>('select count(*) as n from report_subscribers').n
    db.close()

    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: valid() },
    })
    expect(res.status()).toBe(200)

    const after = openDb()
    expect(after.one<{ n: number }>('select count(*) as n from report_subscribers').n).toBe(before)
    after.close()
  })

  test('writes nothing when any answer fails', async ({ request }) => {
    const db = openDb()
    const before = db.one<{ n: number }>('select count(*) as n from responses').n
    db.close()

    await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: { ...valid(), languages: ['bogus'] } },
    })

    const after = openDb()
    expect(after.one<{ n: number }>('select count(*) as n from responses').n).toBe(before)
    after.close()
  })

  test('rejects an unknown edition', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: '1999', answers: {} },
    })
    expect(res.status()).toBe(404)
  })

  test('stores nothing when the honeypot is filled', async ({ request }) => {
    const db = openDb()
    const before = db.one<{ n: number }>('select count(*) as n from responses').n
    db.close()

    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: valid(), hp: 'https://spam.example' },
    })
    expect(res.status()).toBe(400)

    const after = openDb()
    expect(after.one<{ n: number }>('select count(*) as n from responses').n).toBe(before)
    after.close()
  })

  test('checks the honeypot before the edition, so a rejection gives nothing away', async ({
    request,
  }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: '1999', answers: {}, hp: 'x' },
    })
    expect(res.status()).toBe(400)
  })

  test('accepts the empty honeypot the form actually sends', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: valid(), hp: '' },
    })
    expect(res.status()).toBe(200)
  })
})

test.describe('revision provenance', () => {
  test('records which revision of the instrument produced the response', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: valid() },
    })
    const body = await res.json()

    const db = openDb()
    const response = db.one<{ schema_hash: string }>(
      'select schema_hash from responses where id = ?',
      body.id,
    )
    // `schema_version` cannot do this job: it is hand-typed.
    expect(response.schema_hash).toEqual(revisionHash())

    const snapshot = db.one<{ schema: string; hash: string }>(
      'select schema, hash from schema_snapshots where edition = ? and hash = ?',
      EDITION,
      response.schema_hash,
    )
    db.close()

    expect(snapshot).toBeTruthy()
    // The archive is self-verifying: what is stored is the text that was hashed.
    expect(createHash('sha256').update(snapshot.schema).digest('hex')).toBe(snapshot.hash)
  })

  test('the archived revision decodes every option key stored against it', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: valid() },
    })
    const body = await res.json()

    const db = openDb()
    const snapshot = db.one<{ schema: string }>(
      'select s.schema as schema from responses r join schema_snapshots s on s.hash = r.schema_hash and s.edition = r.edition where r.id = ?',
      body.id,
    )
    const rows = db.all<{ question_key: string; value_key: string }>(
      "select question_key, value_key from answers where response = ? and value_key != ''",
      body.id,
    )
    db.close()

    // An option key retired from the live file still resolves against the
    // instrument the answer was collected from.
    const archived: Question[] = JSON.parse(snapshot.schema).sections.flatMap(
      (s: { questions: Question[] }) => s.questions,
    )
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      const question = archived.find((q) => q.key === row.question_key)!
      expect(question, `${row.question_key} is missing from the snapshot`).toBeTruthy()
      if (question.type === 'boolean') continue
      const keys =
        question.type === 'matrix'
          ? question.columns!.map((c) => c.key)
          : (question.options ?? []).map((o) => o.key).concat('other')
      expect(keys, `${row.question_key} = ${row.value_key}`).toContain(row.value_key)
    }
  })
})

test.describe('what stays mandatory', () => {
  const reject = async (
    request: import('@playwright/test').APIRequestContext,
    answers: Record<string, unknown>,
    key: string,
    code: string,
  ) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers },
    })
    expect(res.status()).toBe(400)
    expect((await res.json()).data?.[key]?.code).toBe(code)
  }

  test('consent is enforced by role, not by the required flag', async ({ request }) => {
    await reject(request, {}, 'consent', 'validation_consent_required')
    const { consent: _omitted, ...withoutConsent } = valid()
    await reject(request, withoutConsent, 'consent', 'validation_consent_required')
    await reject(request, { ...valid(), consent: false }, 'consent', 'validation_consent_required')
  })

  test('heard_about is required', async ({ request }) => {
    const { heard_about: _omitted, ...without } = valid()
    await reject(request, without, 'heard_about', 'validation_required')
  })

  test('consent and heard_about alone are enough', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: {
        edition: EDITION,
        answers: { consent: true, heard_about: byKey('heard_about').options![0].key },
      },
    })
    expect(res.status()).toBe(200)
  })
})

test.describe('optional is not unvalidated', () => {
  test('omitting an optional question stores nothing for it', async ({ request }) => {
    const { experience_years: _omitted, ...without } = valid()
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: without },
    })
    expect(res.status()).toBe(200)
    expect(answersFor((await res.json()).id, 'experience_years')).toHaveLength(0)
  })

  test.describe('but a wrong value is still wrong', () => {
    const cases: [string, unknown, string, string][] = [
      ['unknown option', 'bogus', 'experience_years', 'validation_unknown_option'],
      ['unknown option on an optional question', 'notepad_dot_exe', 'primary_editor', 'validation_unknown_option'],
      ['out-of-range scale', 9, 'job_satisfaction', 'validation_out_of_range'],
      ['unknown question', 'x', 'not_a_question', 'validation_unknown_question'],
    ]
    for (const [label, value, key, code] of cases) {
      test(label, async ({ request }) => {
        const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
          data: { edition: EDITION, answers: { ...valid(), [key]: value } },
        })
        expect(res.status()).toBe(400)
        expect((await res.json()).data?.[key]?.code).toBe(code)
      })
    }
  })
})

test.describe('conditional questions', () => {
  test('answering one that does not apply is rejected', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: { ...valid(), hiring_challenge: 'we cannot find seniors' } },
    })
    expect(res.status()).toBe(400)
    expect((await res.json()).data?.hiring_challenge?.code).toBe('validation_not_applicable')
  })

  test('a visible one may be answered or left blank', async ({ request }) => {
    for (const answers of [
      { ...valid(), hiring_involvement: 'yes' },
      { ...valid(), hiring_involvement: 'yes', hiring_challenge: 'we cannot find seniors' },
    ]) {
      const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
        data: { edition: EDITION, answers },
      })
      expect(res.status()).toBe(200)
    }
  })
})

test.describe('matrix', () => {
  test('accepts a partial answer, storing only the rows given', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: { ...valid(), frontend_frameworks: { react: 'use_again' } } },
    })
    expect(res.status()).toBe(200)
    const rows = answersFor((await res.json()).id, 'frontend_frameworks')
    expect(rows.map((r) => r.row_key)).toEqual(['react'])
  })

  test('rejects an unknown column', async ({ request }) => {
    const bogus = Object.fromEntries(byKey('frontend_frameworks').rows!.map((r) => [r.key, 'bogus']))
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: { ...valid(), frontend_frameworks: bogus } },
    })
    expect(res.status()).toBe(400)
  })
})

test.describe('selection bounds', () => {
  // No question carries a minSelect any more, so validation_too_few_options is
  // covered by the unit suite in frontend/.
  test('job_priorities takes at most three', async ({ request }) => {
    const keys = byKey('job_priorities').options!.map((o) => o.key)
    const send = (n: number) =>
      request.post(`${BACKEND_URL}/api/survey/submit`, {
        data: { edition: EDITION, answers: { ...valid(), job_priorities: keys.slice(0, n) } },
      })

    const tooMany = await send(4)
    expect((await tooMany.json()).data?.job_priorities?.code).toBe('validation_too_many_options')

    expect((await send(3)).status()).toBe(200)
    expect((await send(1)).status()).toBe(200)
  })
})

test.describe('write-in', () => {
  const withOther = () => ({
    ...valid(),
    job_priorities: byKey('job_priorities').options!.slice(0, 3).map((o) => o.key),
    primary_editor: 'other',
    primary_editor__other: 'Helix',
  })

  test('stores the choice as "other" with the text alongside', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: { edition: EDITION, answers: withOther() },
    })
    expect(res.status()).toBe(200)
    const [row] = answersFor((await res.json()).id, 'primary_editor')
    expect(row.value_key).toBe('other')
    expect(row.value_text).toBe('Helix')
  })

  test('sits alongside real options on a multi-select', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: {
        edition: EDITION,
        answers: { ...withOther(), languages: ['javascript', 'other'], languages__other: 'Elixir' },
      },
    })
    expect(res.status()).toBe(200)
    const rows = answersFor((await res.json()).id, 'languages')
    expect(rows).toHaveLength(2)
    expect(rows.find((r) => r.value_key === 'other')?.value_text).toBe('Elixir')
  })

  test.describe('rejects a half-formed write-in', () => {
    const cases: [string, () => Record<string, unknown>, string][] = [
      [
        'choosing other with no text',
        () => {
          const a = withOther()
          delete a.primary_editor__other
          return a
        },
        'validation_other_required',
      ],
      [
        'text without choosing other',
        () => ({ ...withOther(), primary_editor: 'vscode' }),
        'validation_other_not_selected',
      ],
      [
        'text longer than the cap',
        () => ({ ...withOther(), primary_editor__other: 'x'.repeat(250) }),
        'validation_too_long',
      ],
    ]
    for (const [label, build, code] of cases) {
      test(label, async ({ request }) => {
        const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
          data: { edition: EDITION, answers: build() },
        })
        expect(res.status()).toBe(400)
        expect((await res.json()).data?.primary_editor?.code).toBe(code)
      })
    }
  })

  test('is refused where allowOther is off', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/submit`, {
      data: {
        edition: EDITION,
        answers: { ...withOther(), job_seeking_status: 'other', job_seeking_status__other: 'sort of' },
      },
    })
    expect(res.status()).toBe(400)
    expect((await res.json()).data).toHaveProperty('job_seeking_status')
  })
})

test.describe('served schema', () => {
  test('marks the two special questions by role', () => {
    expect(questions.some((q) => q.role === 'consent')).toBe(true)
    expect(questions.some((q) => q.role === 'report_email')).toBe(true)
  })

  test('carries no Fillout identifiers and includes the closing block', () => {
    expect(schemaJson).not.toContain('filloutId')
    expect(JSON.parse(schemaJson).closing?.title).toBeTruthy()
  })
})

test.describe('2027 notification signup', () => {
  test('accepts valid 2027 signup and stores it separately', async ({ request }) => {
    const res = await request.post(`${BACKEND_URL}/api/survey/notify`, {
      data: { email: 'Notify-Test@Example.ORG', edition: '2027', hp: '' },
    })
    expect(res.status()).toBe(200)
    expect(await res.json()).toEqual({ ok: true, edition: '2027' })

    const db = openDb()
    const subs = db.all<{ email: string; edition: string }>(
      "select email, edition from report_subscribers where email = 'notify-test@example.org' and edition = '2027'",
    )
    db.close()
    expect(subs).toHaveLength(1)
  })

  test('rejects invalid email and filled honeypot', async ({ request }) => {
    const badEmail = await request.post(`${BACKEND_URL}/api/survey/notify`, {
      data: { email: 'not-an-email', edition: '2027', hp: '' },
    })
    expect(badEmail.status()).toBe(400)
    expect((await badEmail.json()).data?.email?.code).toBe('validation_invalid_email')

    const bot = await request.post(`${BACKEND_URL}/api/survey/notify`, {
      data: { email: 'bot@example.com', edition: '2027', hp: 'https://spam.example' },
    })
    expect(bot.status()).toBe(400)
  })
})
