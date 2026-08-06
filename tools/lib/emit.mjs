import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { FORBIDDEN_TABLES } from './read.mjs'

/** Writing the two extracts, and proving what is in them. */

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value)
  return /["\n\r,]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function toCsv(columns, rows) {
  const lines = [columns.map(csvCell).join(',')]
  for (const row of rows) lines.push(columns.map((column) => csvCell(row[column])).join(','))
  return `${lines.join('\n')}\n`
}

export function writeCsv(path, columns, rows) {
  writeFileSync(path, toCsv(columns, rows), 'utf8')
}

/**
 * The internal analysis copy: full detail, sanitised of everything that ties a
 * row to a person or a moment.
 *
 * Same three table names and columns as the live database minus the
 * timestamps, so the queries in backend/README.md run against it unchanged.
 * It is not k-anonymised — that is what makes it useful and what makes it
 * unpublishable.
 */
export function writeAnalysisDb(path, { edition, responses, answers, snapshots }) {
  rmSync(path, { force: true })
  const db = new DatabaseSync(path)
  try {
    db.exec(`
      create table responses (
        id text primary key,
        edition text not null,
        schema_version text,
        schema_hash text,
        source text
      );
      create table answers (
        response text not null references responses(id) on delete cascade,
        edition text not null,
        question_key text not null,
        row_key text,
        value_key text,
        value_text text,
        value_number real
      );
      create table schema_snapshots (
        edition text not null,
        version text,
        hash text not null,
        schema text not null,
        primary key (edition, hash)
      );
      create index idx_answers_analysis on answers (edition, question_key, value_key);
      create index idx_answers_matrix on answers (edition, question_key, row_key, value_key);
      create index idx_answers_response on answers (response);
    `)

    const insertResponse = db.prepare(
      'insert into responses (id, edition, schema_version, schema_hash, source) values (?, ?, ?, ?, ?)',
    )
    const insertAnswer = db.prepare(
      'insert into answers (response, edition, question_key, row_key, value_key, value_text, value_number) values (?, ?, ?, ?, ?, ?, ?)',
    )

    // Inserted in the shuffled order they arrive in, so rowid order — the only
    // ordering a plain SELECT exposes — is not arrival order.
    for (const response of responses) {
      insertResponse.run(
        response.id,
        response.edition,
        response.schema_version ?? '',
        response.schema_hash ?? '',
        response.source ?? '',
      )
      for (const answer of answers.get(response.id) ?? []) {
        insertAnswer.run(
          response.id,
          edition,
          answer.question_key,
          answer.row_key ?? '',
          answer.value_key ?? '',
          answer.value_text ?? '',
          answer.value_number ?? null,
        )
      }
    }

    const insertSnapshot = db.prepare(
      'insert or replace into schema_snapshots (edition, version, hash, schema) values (?, ?, ?, ?)',
    )
    for (const snapshot of snapshots) {
      insertSnapshot.run(
        snapshot.edition,
        snapshot.version ?? '',
        snapshot.hash,
        JSON.stringify(snapshot.schema),
      )
    }
  } finally {
    db.close()
  }
}

/**
 * Re-opens an output database and checks it holds nothing it should not.
 *
 * Cheap, and it catches the failure that matters: a future edit that adds a
 * table to the copy loop without thinking about which tables are allowed out.
 */
export function auditDb(path) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const tables = db
      .prepare("select name from sqlite_master where type = 'table'")
      .all()
      .map((row) => row.name)
    const forbidden = tables.filter((name) => FORBIDDEN_TABLES.includes(name))

    const timestamps = []
    for (const table of tables) {
      for (const column of db.prepare(`pragma table_info(${table})`).all()) {
        if (/^(created|updated)$/i.test(column.name)) timestamps.push(`${table}.${column.name}`)
      }
    }
    return { tables, forbidden, timestamps }
  } finally {
    db.close()
  }
}

export function ensureDir(path) {
  mkdirSync(path, { recursive: true })
  return path
}

export function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

export function writeText(path, text) {
  writeFileSync(path, text.endsWith('\n') ? text : `${text}\n`, 'utf8')
}

export const outPath = (dir, ...parts) => join(dir, ...parts)
