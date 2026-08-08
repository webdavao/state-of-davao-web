import { EDITION } from '@/lib/edition'

export const BADGE_IMAGE = `/badge/${EDITION}.jpg`

export const BADGE_FILENAME = `state-of-davao-web-${EDITION}-badge.jpg`

/** Empty until the reward template exists in Davi; the closing screen then
 *  drops the Davi action and offers the download alone. */
export const BADGE_CLAIM_URL = import.meta.env.VITE_BADGE_CLAIM_URL || ''
