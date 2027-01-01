import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

export const TESTS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = resolve(TESTS_DIR, '..')
export const WORK = join(TESTS_DIR, '.work')

export const EDITION = process.env.TEST_EDITION ?? '2026'
export const PORTS = {
  backend: Number(process.env.TEST_BACKEND_PORT ?? 8390),
  storybook: Number(process.env.TEST_STORYBOOK_PORT ?? 6390),
}

export const BACKEND_URL = `http://127.0.0.1:${PORTS.backend}`
// One origin: the compiled Go/PBSSR binary serves both the API and SSR routes.
export const FRONTEND_URL = BACKEND_URL
export const STORYBOOK_URL = `http://127.0.0.1:${PORTS.storybook}`

export const WORK_BACKEND = join(WORK, 'backend')
export const WORK_DATA = join(WORK, 'pb_data')
export const DB_PATH = join(WORK_DATA, 'data.db')
export const SERVER_BIN = join(WORK, 'bin', process.platform === 'win32' ? 'sodw.exe' : 'sodw')

const SSR_MANIFEST = join(REPO, 'frontend', 'dist', 'server', 'ssr', 'pbssr-manifest.json')
const FRONTEND_DIR = join(REPO, 'frontend')

function newestMtimeMs(targetPath: string): number {
  if (!existsSync(targetPath)) return 0
  const stat = statSync(targetPath)
  if (!stat.isDirectory()) return stat.mtimeMs
  let newest = stat.mtimeMs
  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    const child = newestMtimeMs(join(targetPath, entry.name))
    if (child > newest) newest = child
  }
  return newest
}

function isFrontendDistStale(): boolean {
  if (!existsSync(SSR_MANIFEST)) return true
  const manifestMtime = statSync(SSR_MANIFEST).mtimeMs
  const inputs = ['src', 'public', 'index.html', 'vite.config.ts', 'package.json', 'package-lock.json']
  return inputs.some((rel) => newestMtimeMs(join(FRONTEND_DIR, rel)) > manifestMtime)
}

/**
 * Ensures frontend/dist is built (when missing, stale, or SODW_REBUILD=1) and
 * compiles the Go/PBSSR binary into .work/bin/sodw. Set SODW_SKIP_BUILD=1 to
 * reuse an existing binary without invoking npm or go.
 */
export function ensureServerBinary(): string {
  if (!process.env.SODW_SKIP_BUILD) {
    if (process.env.SODW_REBUILD === '1' || isFrontendDistStale()) {
      rmSync(join(FRONTEND_DIR, 'dist', 'client'), { recursive: true, force: true })
      rmSync(join(FRONTEND_DIR, 'dist', 'server'), { recursive: true, force: true })
      execFileSync('npm', ['run', 'build'], { cwd: FRONTEND_DIR, stdio: 'inherit' })
    }
    mkdirSync(dirname(SERVER_BIN), { recursive: true })
    execFileSync('go', ['build', '-o', SERVER_BIN, './cmd/sodw'], {
      cwd: REPO,
      stdio: 'inherit',
    })
  }
  if (!existsSync(SERVER_BIN)) {
    throw new Error(`server binary not found at ${SERVER_BIN} (unset SODW_SKIP_BUILD to build it)`)
  }
  return SERVER_BIN
}

/**
 * A copy, because opening the edition means editing the schema and the real one
 * has to stay in whatever state the repo holds it.
 */
export function prepareBackend(): void {
  rmSync(WORK_BACKEND, { recursive: true, force: true })
  rmSync(WORK_DATA, { recursive: true, force: true })
  mkdirSync(WORK_BACKEND, { recursive: true })
  cpSync(join(REPO, 'backend', 'pb_migrations'), join(WORK_BACKEND, 'pb_migrations'), {
    recursive: true,
  })
  cpSync(join(REPO, 'backend', 'schema'), join(WORK_BACKEND, 'schema'), {
    recursive: true,
  })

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
