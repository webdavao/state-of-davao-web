/**
 * Which edition this build collects for.
 *
 * Shared rather than read from `import.meta.env` in each route, so the landing
 * page and the form can never disagree about which schema they are talking
 * about — they share a React Query cache entry keyed on exactly this value.
 */
export const EDITION = import.meta.env.VITE_SURVEY_EDITION || '2026'
