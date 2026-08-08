import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Checked against the emitted header rather than trusted, because the reason
// each is excluded lives several files away from where columns are chosen.
const BANNED_COLUMNS = [/^created$/i, /^updated$/i, /^email$/i, /^ip$/i, /^user_?agent$/i]

/** Should be empty. */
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
  // BOM only for files a person opens: without one Excel reads a UTF-8 CSV as
  // the local codepage. Off elsewhere, since a naive parser will not strip it.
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
