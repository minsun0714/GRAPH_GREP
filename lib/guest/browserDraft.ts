// Phase 1 browser-only adapter; NOT the OAuth server draft implementation.
import type { GuestDraft, GuestDraftAdapter } from './contracts'
const STORAGE_KEY = 'graphgrep:guest-draft:v1'
export function saveGuestDraft(draft: GuestDraft): void {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
}
export function readGuestDraft(): GuestDraft | null {
  const raw = sessionStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  const value: unknown = JSON.parse(raw)
  if (!value || typeof value !== 'object') return null
  const d = value as Record<string, unknown>
  if (
    (d.exampleOpen !== undefined && typeof d.exampleOpen !== 'boolean') ||
    typeof d.question !== 'string' ||
    !['send', 'restore'].includes(String(d.intent)) ||
    !(d.selectedId === null || typeof d.selectedId === 'string') ||
    typeof d.readingWiki !== 'boolean' ||
    !['conversation', 'graph'].includes(String(d.panel)) ||
    typeof d.scrollTop !== 'number' ||
    !Number.isFinite(d.scrollTop)
  )
    return null
  // Older drafts restore input, never implicitly opt into the example.
  return { ...d, exampleOpen: d.exampleOpen === true } as GuestDraft
}

export const browserDraftAdapter: GuestDraftAdapter = { save: saveGuestDraft, read: readGuestDraft }
