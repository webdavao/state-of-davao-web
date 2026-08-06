#!/usr/bin/env node
import { cpSync, existsSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Copies the built app into backend/pb_public.
 *
 * PocketBase serves that directory statically at `/`, which puts the app and
 * the API on one origin — the reason VITE_POCKETBASE_URL defaults to empty.
 * `pb_hooks/spa.pb.js` is what serves it: client-side routes resolve to
 * index.html and everything else 404s.
 *
 * The target is wiped first: a stale asset left behind from an earlier build
 * still gets served, and hashed filenames mean it would never be overwritten.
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
