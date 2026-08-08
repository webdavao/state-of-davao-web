import { NOT_ASKED, SUPPRESSED, UNKNOWN_REVISION } from './shape.mjs'

// Global recoding along the hierarchies below, then local suppression of
// whatever is still too rare. Not an optimal k-anonymiser, and no l-diversity
// or t-closeness; the report says where it cannot reach.

// Salary is absent on purpose: it is the sensitive attribute the row exposes,
// not a key used to find the row.
export const DEFAULT_QUASI_IDENTIFIERS = [
  'age_range',
  'gender_identity',
  'primary_role',
  'experience_years',
  'company_size',
  'industry',
  'employer_location',
  'location',
]

export const SENSITIVE_COLUMN = 'monthly_salary_php'

// Already an absence of information: generalising these would merge "not
// asked" into a real category.
const PASSTHROUGH = new Set(['', NOT_ASKED, UNKNOWN_REVISION, SUPPRESSED])

// Level 1 upward; level 0 is as collected and the step past the last level is
// suppression. A value with no mapping at a level passes through unchanged.
export const HIERARCHIES = {
  industry: [
    {
      it_software: 'software',
      bpo: 'software',
      ecommerce: 'commerce',
      finance: 'commerce',
      logistics: 'commerce',
      real_estate: 'commerce',
      agriculture: 'commerce',
      marketing: 'services',
      media: 'services',
      education: 'public_sector',
      government: 'public_sector',
      healthcare: 'public_sector',
      nonprofit: 'public_sector',
    },
  ],
  employer_location: [
    { apac: 'abroad', north_america: 'abroad', europe: 'abroad', other_abroad: 'abroad' },
  ],
  company_size: [
    {
      '1_10': 'under_50',
      '11_50': 'under_50',
      '51_200': '51_1000',
      '201_1000': '51_1000',
    },
  ],
  primary_role: [
    {
      frontend: 'engineering',
      backend: 'engineering',
      fullstack: 'engineering',
      mobile: 'engineering',
      architect: 'engineering',
      devops: 'infrastructure',
      security: 'infrastructure',
      data_ml: 'infrastructure',
      ui_ux: 'design_and_docs',
      tech_writer: 'design_and_docs',
      qa: 'quality',
      manager: 'leadership',
    },
  ],
  age_range: [
    { under_18: 'under_25', '18_24': 'under_25', '45_54': '45_plus', '55_plus': '45_plus' },
    { under_25: 'under_35', '25_34': 'under_35', '35_44': '35_plus', '45_plus': '35_plus' },
  ],
  experience_years: [
    { none_yet: 'under_3', lt_1: 'under_3', '1_2': 'under_3', '3_5': '3_10', '6_10': '3_10' },
  ],
  location: [{ davao_city: 'davao_area', davao_region: 'davao_area' }],
  // Coarsening gender into "man / not man" is worse than dropping it, so
  // suppression is the only step available.
  gender_identity: [],
}

// Least analytically costly first.
export const COARSEN_ORDER = [
  'industry',
  'employer_location',
  'company_size',
  'primary_role',
  'location',
  'experience_years',
  'age_range',
  'gender_identity',
]

function generalise(value, column, level) {
  if (level === 0 || PASSTHROUGH.has(value)) return value
  const steps = HIERARCHIES[column] ?? []
  if (level > steps.length) return SUPPRESSED
  let out = value
  for (let i = 0; i < level; i++) out = steps[i][out] ?? out
  return out
}

const maxLevel = (column) => (HIERARCHIES[column] ?? []).length + 1

function classKey(record, quasiIdentifiers) {
  return quasiIdentifiers.map((column) => `${column}=${record[column] ?? ''}`).join('|')
}

function groupBy(records, quasiIdentifiers) {
  const classes = new Map()
  for (const record of records) {
    const key = classKey(record, quasiIdentifiers)
    if (!classes.has(key)) classes.set(key, [])
    classes.get(key).push(record)
  }
  return classes
}

// Such rows group together but are not a class in the disclosure sense: there
// is nothing left in them to match a person against.
const fullySuppressed = (record, quasiIdentifiers) =>
  quasiIdentifiers.length > 0 && quasiIdentifiers.every((column) => record[column] === SUPPRESSED)

/**
 * Generalises and suppresses until every equivalence class has at least `k`
 * members, and reports every step it took. Records are copied, never mutated.
 */
export function anonymise(
  records,
  { k = 5, quasiIdentifiers = DEFAULT_QUASI_IDENTIFIERS, maxSuppressionRate = 0.05 } = {},
) {
  const present = quasiIdentifiers.filter((column) =>
    records.some((record) => record[column] !== undefined),
  )
  const levels = Object.fromEntries(present.map((column) => [column, 0]))
  const exhausted = new Set()
  const steps = []

  const build = () =>
    records.map((record) => {
      const next = { ...record }
      for (const column of present) next[column] = generalise(record[column], column, levels[column])
      return next
    })

  const atRisk = (rows) =>
    [...groupBy(rows, present).values()].filter((group) => group.length < k)

  const countRows = (groups) => groups.reduce((n, group) => n + group.length, 0)

  const budget = Math.max(1, Math.ceil(records.length * maxSuppressionRate))

  let working = build()
  let small = atRisk(working)

  while (countRows(small) > budget) {
    const next = COARSEN_ORDER.find(
      (column) =>
        present.includes(column) && !exhausted.has(column) && levels[column] < maxLevel(column),
    )
    if (!next) break

    const before = countRows(small)
    levels[next] += 1
    const candidate = build()
    const candidateSmall = atRisk(candidate)

    if (countRows(candidateSmall) >= before) {
      levels[next] -= 1
      exhausted.add(next)
      continue
    }

    steps.push({
      column: next,
      level: levels[next],
      action: levels[next] > (HIERARCHIES[next] ?? []).length ? 'suppressed' : 'generalised',
      rowsAtRisk: before,
    })
    working = candidate
    small = candidateSmall
    // A column that did nothing alone can work once another has moved.
    // Terminates anyway: each accepted step strictly reduces an integer count.
    exhausted.clear()
  }

  let locallySuppressed = 0
  for (const rows of small) {
    for (const record of rows) {
      for (const column of present) record[column] = SUPPRESSED
      locallySuppressed += 1
    }
  }

  return {
    records: working,
    levels,
    steps,
    quasiIdentifiers: present,
    k,
    budget,
    locallySuppressed,
    residualClassesBelowK: atRisk(working).filter(
      (group) => !fullySuppressed(group[0], present),
    ).length,
  }
}

/**
 * What k-anonymity does not cover. `uniqueRecords` is computed over *every*
 * published column, not just the quasi-identifiers; `homogeneousClasses`
 * counts classes where every member gave the same sensitive value.
 */
export function residualRisk(records, { quasiIdentifiers, k, sensitive = SENSITIVE_COLUMN }) {
  const classes = groupBy(records, quasiIdentifiers)

  let homogeneous = 0
  let homogeneousRows = 0
  for (const rows of classes.values()) {
    if (rows.length < 2) continue
    const values = new Set(rows.map((row) => row[sensitive]).filter((v) => v && v !== SUPPRESSED))
    if (values.size === 1) {
      homogeneous += 1
      homogeneousRows += rows.length
    }
  }

  const whole = new Map()
  for (const record of records) {
    const key = JSON.stringify(Object.entries(record).sort())
    whole.set(key, (whole.get(key) ?? 0) + 1)
  }

  const live = [...classes.values()].filter((rows) => !fullySuppressed(rows[0], quasiIdentifiers))
  const sizes = live.map((rows) => rows.length).sort((a, b) => a - b)

  return {
    classes: live.length,
    smallestClass: sizes[0] ?? 0,
    classesBelowK: sizes.filter((size) => size < k).length,
    uniqueRecords: [...whole.values()].filter((count) => count === 1).length,
    homogeneousClasses: homogeneous,
    homogeneousRows,
  }
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/
const URL = /\b(?:https?:\/\/|www\.)\S+/i
const PHONE = /(?:\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}|\b\d{7,}\b/
const PROPER_NOUNS = /\b(?:[A-Z][a-z]{2,}\s+){2,}[A-Z][a-z]{2,}\b/

/** Flags patterns that often mean self-identification. A human still reads them. */
export function scanFreeText(entries) {
  const flags = []
  entries.forEach((entry, index) => {
    const reasons = []
    if (EMAIL.test(entry.text)) reasons.push('email address')
    if (URL.test(entry.text)) reasons.push('link')
    if (PHONE.test(entry.text)) reasons.push('phone or long number')
    if (PROPER_NOUNS.test(entry.text)) reasons.push('run of proper nouns')
    if (reasons.length) flags.push({ index, question_key: entry.question_key, reasons })
  })
  return flags
}

export function findEmails(records) {
  const hits = []
  for (const [index, record] of records.entries()) {
    for (const [column, value] of Object.entries(record)) {
      if (typeof value === 'string' && EMAIL.test(value)) hits.push({ index, column })
    }
  }
  return hits
}

/** Respondents who gave the matrix the same answer down every row. */
export function findStraightlining(records, columns) {
  const matrix = columns.filter((column) => column.type === 'matrix').map((column) => column.name)
  if (matrix.length < 3) return { checked: 0, straightlined: 0 }

  let checked = 0
  let straightlined = 0
  for (const record of records) {
    const values = matrix.map((name) => record[name]).filter((value) => value && value !== NOT_ASKED)
    if (values.length < matrix.length) continue
    checked += 1
    if (new Set(values).size === 1) straightlined += 1
  }
  return { checked, straightlined }
}
