import { NOT_ASKED, SUPPRESSED, UNKNOWN_REVISION } from './shape.mjs'

/**
 * Statistical disclosure control for the published extract.
 *
 * No single answer here identifies anybody. The combination does: in a
 * city-scale community of a few hundred respondents, "woman, 35-44,
 * engineering manager, agritech, 51-200 people, Davao-based" is one person,
 * and her salary band is on the same row. That is the whole risk, and it is
 * not addressed by the collection-level rules in backend/README.md, which stop
 * the answers being joined to an address rather than to a person.
 *
 * What this implements is deliberately simple and worth understanding before
 * relying on it: global recoding along declared generalisation hierarchies,
 * then full local suppression of whatever is still too rare. It is not an
 * optimal k-anonymiser and it does not defend against attribute disclosure
 * beyond reporting where a class is homogeneous. Where it cannot reach, it
 * says so in the report rather than quietly passing.
 */

/**
 * Answers that identify in combination rather than on their own.
 *
 * Salary is deliberately absent: it is the *sensitive* attribute the rest of
 * the row would expose, not one of the keys used to find the row.
 */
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

/** The attribute the quasi-identifiers must not be allowed to single out. */
export const SENSITIVE_COLUMN = 'monthly_salary_php'

/**
 * Values that are already an absence of information. Generalising them would
 * merge "not asked" into a real category and invent data.
 */
const PASSTHROUGH = new Set(['', NOT_ASKED, UNKNOWN_REVISION, SUPPRESSED])

/**
 * Generalisation hierarchies, level 1 upward. Level 0 is as collected, and the
 * step past the last level is suppression.
 *
 * A value with no mapping at a level passes through unchanged — write-ins
 * (`other`) and any option added mid-edition included, which is why the last
 * resort is suppression rather than a catch-all bucket.
 */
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
  // No hierarchy. Coarsening gender into "man / not man" is worse than dropping
  // it, so the only step available is suppression.
  gender_identity: [],
}

/**
 * The order columns are generalised in: least analytically costly first.
 *
 * Industry and employer location survive bucketing well. Age and experience
 * are load-bearing for most of the report, so they go late, and gender —
 * which can only be suppressed — goes last.
 */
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

/**
 * A record whose every quasi-identifier has been removed. Such rows group
 * together and are not a class in the disclosure sense: there is nothing left
 * in them to match a person against, so counting them as a failure would
 * report a risk that is not there and hide the ones that are.
 */
const fullySuppressed = (record, quasiIdentifiers) =>
  quasiIdentifiers.length > 0 && quasiIdentifiers.every((column) => record[column] === SUPPRESSED)

/**
 * Generalises and suppresses until every equivalence class has at least `k`
 * members, and reports every step it took.
 *
 * Two rules keep it from destroying the dataset to protect one person.
 * Generalising stops once the records still at risk fit inside
 * `maxSuppressionRate` of the sample, because blanking eight columns on one
 * outlier costs less than bucketing eight columns for everybody. And a step
 * that does not reduce the number of at-risk records is rolled back, because
 * an outlier that is rare on gender is not made less rare by bucketing
 * industry.
 *
 * Records are copied, never mutated: the internal extract keeps full detail
 * and only the published bundle is reduced.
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
      // No help on its own. Put the detail back and set the column aside: an
      // outlier who is rare on gender is not made less rare by bucketing
      // industry, and spending industry on it costs the whole report.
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
    // Set aside is not ruled out: a column that did nothing alone can work once
    // another has moved. Clearing on every accepted step is what lets pairs be
    // found, and the loop still terminates because each accepted step strictly
    // reduces an integer count.
    exhausted.clear()
  }

  // Whatever is left is rare on a combination that generalising cannot rescue.
  // Blanking every quasi-identifier on those rows keeps the rest of their
  // answers — languages, AI use, community participation — which is most of
  // the value, and is milder than dropping the respondent entirely.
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
 * What is still exposed after k-anonymity, which is not nothing.
 *
 * `uniqueRecords` is the number that matters most and the one k-anonymity does
 * not cover: it is computed over *every* published column, so a unique
 * combination of thirteen languages counts even though no declared
 * quasi-identifier does. `homogeneousClasses` is the other gap — a class of
 * five people who all chose the same salary band discloses that band to all
 * five without any of them being identified.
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

  // Rows stripped of every quasi-identifier are excluded: they group together
  // and there is nothing left in them to match a person against.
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

/**
 * Nothing here can decide whether a sentence identifies its author, so it does
 * not try. It surfaces the four patterns that most often mean it does, and
 * leaves a human to read them.
 */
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

/** Any email address reaching an output file is a hard stop, wherever from. */
export function findEmails(records) {
  const hits = []
  for (const [index, record] of records.entries()) {
    for (const [column, value] of Object.entries(record)) {
      if (typeof value === 'string' && EMAIL.test(value)) hits.push({ index, column })
    }
  }
  return hits
}

/**
 * Respondents who gave the matrix the same answer down every row.
 *
 * A six-row grid is the cheapest place in the survey to satisfice, and a report
 * that silently includes straight columns overstates whichever one they land
 * on. Counted, not dropped: the judgement is the analyst's.
 */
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
