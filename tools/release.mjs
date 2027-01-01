#!/usr/bin/env node
import { parseArgs } from 'node:util'

import { packRelease, verifyRelease } from './lib/release.mjs'

const USAGE = `Usage:
  Pack an immutable release bundle:
    node tools/release.mjs \\
      --public <dir> \\
      --editorial <editorial.json> \\
      --methodology <methodology.md> \\
      --out <editions/<year>/v<n>> \\
      [--version v1] [--commit <sha>] [--force]

  Verify an existing release bundle:
    node tools/release.mjs --verify <release-dir>
`

function main(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      public: { type: 'string' },
      editorial: { type: 'string' },
      methodology: { type: 'string' },
      out: { type: 'string' },
      version: { type: 'string', default: 'v1' },
      commit: { type: 'string', default: '' },
      force: { type: 'boolean', default: false },
      verify: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })

  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }

  if (values.verify) {
    const result = verifyRelease(values.verify)
    if (result.ok) {
      process.stdout.write(
        `ok   ${values.verify} — verified ${result.filesChecked} file checksum(s), aggregate-only contract, and zero leaked suppressed counts\n`,
      )
      return 0
    }
    process.stderr.write(`FAIL ${values.verify}\n`)
    for (const err of result.errors) {
      process.stderr.write(`  - ${err}\n`)
    }
    return 1
  }

  for (const flag of ['public', 'editorial', 'methodology', 'out']) {
    if (!values[flag]) {
      process.stderr.write(`Missing required flag --${flag}\n\n${USAGE}`)
      return 1
    }
  }

  try {
    const { outDir, manifest } = packRelease({
      publicDir: values.public,
      editorialPath: values.editorial,
      methodologyPath: values.methodology,
      outDir: values.out,
      version: values.version,
      commit: values.commit,
      force: values.force,
    })

    process.stdout.write(
      [
        `Packed release ${manifest.edition} ${manifest.version} -> ${outDir}`,
        `  verified responses: ${manifest.sample.verifiedResponses}`,
        `  k:                  ${manifest.disclosure.k} (aggregate-only, complementary suppression)`,
        `  files:              ${manifest.files.length} (+ manifest.json)`,
        '',
      ].join('\n'),
    )
    return 0
  } catch (err) {
    process.stderr.write(`FAIL ${err.message}\n`)
    return 1
  }
}

process.exitCode = main(process.argv.slice(2))
