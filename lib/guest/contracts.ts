export type GuestDraft = {
  exampleOpen: boolean
  question: string
  intent: 'send' | 'restore'
  selectedId: string | null
  readingWiki: boolean
  panel: 'conversation' | 'graph'
  scrollTop: number
}

export interface GuestDraftAdapter {
  save(draft: GuestDraft): void | Promise<void>
  read(): GuestDraft | null | Promise<GuestDraft | null>
}
