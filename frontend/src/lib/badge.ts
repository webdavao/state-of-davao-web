import { EDITION } from '@/lib/edition'

/** The artwork, read by both the preview and the download. */
export const BADGE_IMAGE = `/badge/${EDITION}.jpg`

/** What it lands in the downloads folder as. */
export const BADGE_FILENAME = `state-of-davao-web-${EDITION}-badge.jpg`

/**
 * The Davi reward's claim link. Empty is supported: the reward template is
 * created in Davi rather than here, and until it exists the closing screen
 * drops the Davi action and offers the download alone.
 */
export const BADGE_CLAIM_URL = import.meta.env.VITE_BADGE_CLAIM_URL || ''
