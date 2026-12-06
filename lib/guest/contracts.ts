export type GuestDraft = {
  question: string
  intent: 'send' | 'restore'
}

export interface GuestDraftAdapter {
  save(draft: GuestDraft): void | Promise<void>
  read(): GuestDraft | null | Promise<GuestDraft | null>
}
