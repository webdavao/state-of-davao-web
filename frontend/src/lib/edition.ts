/**
 * Which edition this build collects for. Shared so the landing page and the
 * form key the same React Query cache entry.
 */
export const EDITION = import.meta.env.VITE_SURVEY_EDITION || '2026'
