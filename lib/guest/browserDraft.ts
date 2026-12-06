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
  if (typeof d.question !== 'string' || !['send', 'restore'].includes(String(d.intent))) return null
  return { question: d.question, intent: d.intent as 'send' | 'restore' }
}

export const browserDraftAdapter: GuestDraftAdapter = { save: saveGuestDraft, read: readGuestDraft }
