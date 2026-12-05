import { z } from 'zod'
import { browserDraftAdapter } from './browserDraft'
import type { GuestDraft, GuestDraftAdapter } from './contracts'

const draftResponseSchema = z.object({
  data: z.object({
    question: z.string().max(10000),
    intent: z.enum(['send', 'restore']),
    status: z.enum(['pending', 'sent']),
  }),
})

/** UI state + recovery copy stay tab-local. Only question and intent leave the browser. */
export const serverDraftAdapter: GuestDraftAdapter = {
  async save(draft) {
    await browserDraftAdapter.save(draft)
    if (!draft.question.trim()) return
    const response = await fetch('/api/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: draft.question, intent: draft.intent }),
    })
    if (!response.ok)
      throw new Error(
        '초안을 서버에 저장하지 못했어요. 질문은 이 탭에 남아 있어요. 잠시 후 다시 시도해 주세요.'
      )
    draftResponseSchema.parse(await response.json())
  },
  async read() {
    const local = await browserDraftAdapter.read()
    const response = await fetch('/api/draft', { cache: 'no-store' })
    if (response.status === 404) return local
    if (!response.ok)
      throw new Error(
        '서버 초안을 불러오지 못했어요. 이 탭의 질문은 유지했어요. 새로고침해서 다시 시도해 주세요.'
      )
    const { data } = draftResponseSchema.parse(await response.json())
    // Tab-local edits take precedence over the cookie shared by all browser tabs.
    if (local) return local
    if (data.status === 'sent') return null
    return {
      question: data.question,
      intent: data.intent,
      exampleOpen: false,
      selectedId: null,
      readingWiki: false,
      panel: 'conversation',
      scrollTop: 0,
    } satisfies GuestDraft
  },
}
