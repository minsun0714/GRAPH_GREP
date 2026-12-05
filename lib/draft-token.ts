import { createHash, randomBytes } from 'crypto'

export function generateDraftToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString('hex')
  const hash = createHash('sha256').update(raw).digest('hex')
  return { raw, hash }
}

export function hashDraftToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}

export const DRAFT_COOKIE = 'draft-token'
export const DRAFT_PENDING_TTL_SECONDS = 24 * 60 * 60
