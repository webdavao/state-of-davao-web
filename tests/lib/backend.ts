import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

export const TESTS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = resolve(TESTS_DIR, '..')
export const WORK = join(TESTS_DIR, '.work')

export const EDITION = process.env.TEST_EDITION ?? '2026'
export const PORTS = {
  backend: Number(process.env.TEST_BACKEND_PORT ?? 8390),
  frontend: Number(process.env.TEST_FRONTEND_PORT ?? 5390),
  storybook: Number(process.env.TEST_STORYBOOK_PORT ?? 6390),
}

export const BACKEND_URL = `http://127.0.0.1:${PORTS.backend}`
export const FRONTEND_URL = `http://127.0.0.1:${PORTS.frontend}`
export const STORYBOOK_URL = `http://127.0.0.1:${PORTS.storybook}`

export const WORK_BACKEND = join(WORK, 'backend')
export const WORK_DATA = join(WORK, 'pb_data')
export const DB_PATH = join(WORK_DATA, 'data.db')

/** Read from the Dockerfile, so tests exercise what actually ships. */
export function pinnedPocketBaseVersion(): string {
  const dockerfile = readFileSync(join(REPO, 'backend/Dockerfile'), 'utf8')
  const match = dockerfile.match(/ARG PB_VERSION=([\d.]+)/)
  if (!match) throw new Error('could not read PB_VERSION from backend/Dockerfile')
  return match[1]
}

const ARCHES: Record<string, string> = { x64: 'amd64', arm64: 'arm64', arm: 'armv7' }

/** Downloads the pinned binary on first run and caches it under .work. */
export function ensurePocketBase(): string {
  const version = pinnedPocketBaseVersion()
  const dir = join(WORK, 'pocketbase', version)
  const bin = join(dir, 'pocketbase')
  if (existsSync(bin)) return bin

  const arch = ARCHES[process.arch]
  if (!arch) throw new Error(`unsupported architecture: ${process.arch}`)

  console.log(`  fetching PocketBase v${version} (${arch}) — first run only`)
  mkdirSync(dir, { recursive: true })
  const zip = join(dir, 'pb.zip')
  execFileSync('curl', [
    '-sSL',
    '-o',
    zip,
    `https://github.com/pocketbase/pocketbase/releases/download/v${version}/pocketbase_${version}_linux_${arch}.zip`,
  ])
  execFileSync('unzip', ['-q', '-o', zip, 'pocketbase', '-d', dir])
  execFileSync('chmod', ['+x', bin])
  rmSync(zip)
  return bin
}

/**
 * A copy, because opening the edition means editing the schema and the real one
 * has to stay in whatever state the repo holds it.
 */
export function prepareBackend(): void {
  rmSync(WORK_BACKEND, { recursive: true, force: true })
  rmSync(WORK_DATA, { recursive: true, force: true })
  cpSync(join(REPO, 'backend'), WORK_BACKEND, { recursive: true })

  const schemaPath = join(WORK_BACKEND, 'schema', `${EDITION}.json`)
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8'))
  schema.status = 'open'
  writeFileSync(schemaPath, JSON.stringify(schema, null, 2))

  // The shipped migration still runs; this only relaxes the result. Every
  // request arrives from one address and the suite submits past the hourly cap,
  // so left on, whichever tests ran last fail with a 429 that reads as a
  // regression.
  writeFileSync(
    join(WORK_BACKEND, 'pb_migrations', '1999999999_test_no_rate_limit.js'),
    [
      'migrate((app) => {',
      '  const settings = app.settings();',
      '  settings.rateLimits.enabled = false;',
      '  app.save(settings);',
      '});',
      '',
    ].join('\n'),
  )
}

/** Read-only handle on the PocketBase database, for asserting what was stored. */
export function openDb() {
  const db = new DatabaseSync(DB_PATH, { readOnly: true })
  return {
    all: <T = Record<string, unknown>>(sql: string, ...params: unknown[]) =>
      db.prepare(sql).all(...(params as never[])) as T[],
    one: <T = Record<string, unknown>>(sql: string, ...params: unknown[]) =>
      db.prepare(sql).get(...(params as never[])) as T,
    close: () => db.close(),
  }
}

export interface AnswerRow {
  question_key: string
  row_key: string
  value_key: string
  value_text: string
  value_number: number | null
}

/** Rows stored for one response, optionally narrowed to a single question. */
export function answersFor(responseId: string, questionKey?: string): AnswerRow[] {
  const db = openDb()
  try {
    return questionKey
      ? db.all<AnswerRow>(
          'select question_key, row_key, value_key, value_text, value_number from answers where response = ? and question_key = ?',
          responseId,
          questionKey,
        )
      : db.all<AnswerRow>(
          'select question_key, row_key, value_key, value_text, value_number from answers where response = ?',
          responseId,
        )
  } finally {
    db.close()
  }
}
