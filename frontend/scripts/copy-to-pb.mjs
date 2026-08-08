#!/usr/bin/env node
import { cpSync, existsSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Copies the built app into backend/pb_public, which PocketBase serves at `/`.
 * The target is wiped first: hashed filenames mean a stale asset from an
 * earlier build would never be overwritten, and would still be served.
 */

const FRONTEND = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = resolve(FRONTEND, 'dist')
const TARGET = resolve(FRONTEND, '../backend/pb_public')

if (!existsSync(DIST)) {
  console.error('No dist/ — run `npm run build` first.')
  process.exit(1)
}

rmSync(TARGET, { recursive: true, force: true })
cpSync(DIST, TARGET, { recursive: true })

console.log(`Copied ${DIST} -> ${TARGET}`)
console.log('PocketBase will serve it at / the next time it starts.')
