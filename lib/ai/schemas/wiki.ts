import { z } from 'zod'

const SectionBase = z.object({
  heading: z.string().min(1).max(200),
  content: z
    .string()
    .min(1)
    .transform((s) => s.replace(/\\n/g, '\n')),
  // AI가 반환하는 assistant messageId 배열. 서버가 WikiSectionSource 생성에 사용.
  sourceMessageIds: z.array(z.string()),
})

// 위키 최초 생성 시 사용.
export const WikiCreateSchema = z.object({
  sections: z.array(SectionBase).min(1),
})

// 기존 위키 보완 시 사용.
export const WikiEnhanceSchema = z.object({
  hasNewContent: z.boolean(),
  // hasNewContent=false 이면 빈 배열도 허용.
  // stableKey=null: 새 섹션. stableKey=기존값: 해당 섹션 내용 갱신.
  sections: z.array(
    SectionBase.extend({
      stableKey: z.string().nullable(),
    })
  ),
})

export type WikiCreateResult = z.infer<typeof WikiCreateSchema>
export type WikiEnhanceResult = z.infer<typeof WikiEnhanceSchema>
