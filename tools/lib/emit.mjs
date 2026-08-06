import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Writing the extracts, and proving what is in them. */

/**
 * Column names no output may carry, whatever produced it.
 *
 * Submission time is a quasi-identifier on its own and re-links the report
 * addresses to the answers; an address has no business in an extract at all.
 * Checked against the emitted header rather than trusted, because the
 * reason each is excluded lives several files away from where columns are
 * chosen.
 */
const BANNED_COLUMNS = [/^created$/i, /^updated$/i, /^email$/i, /^ip$/i, /^user_?agent$/i]

/** Banned columns found across every output. Should be empty. */
export function auditColumns(outputs) {
  const hits = []
  for (const { name, columns } of outputs) {
    for (const column of columns) {
      if (BANNED_COLUMNS.some((banned) => banned.test(column))) hits.push(`${name}.${column}`)
    }
  }
  return hits
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value)
  return /["\n\r,]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function toCsv(columns, rows) {
  const lines = [columns.map(csvCell).join(',')]
  for (const row of rows) lines.push(columns.map((column) => csvCell(row[column])).join(','))
  return `${lines.join('\n')}\n`
}

export function writeCsv(path, columns, rows, { bom = false } = {}) {
  // A byte-order mark only for files a person opens rather than loads. Excel
  // reads a UTF-8 CSV as the local codepage without one, which turns Bisaya
  // and ₱ into mojibake in the one file whose whole purpose is being read.
  // pandas, duckdb, R and Excel all strip it; leave it off everywhere else,
  // since a naive split-on-comma parser will not.
  writeFileSync(path, `${bom ? '﻿' : ''}${toCsv(columns, rows)}`, 'utf8')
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
