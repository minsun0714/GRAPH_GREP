import { z } from 'zod'
import type { Session, Message, Generation, Draft } from '@/types/api'

export const sessionSchema: z.ZodType<Session> = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  activeGenerationId: z.string().nullable(),
  lastGenerationId: z.string().nullable(),
})
export const messageSchema: z.ZodType<Message> = z.object({
  id: z.string(),
  sessionId: z.string(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  createdAt: z.string(),
})
export const generationSchema: z.ZodType<Generation> = z.object({
  id: z.string(),
  sessionId: z.string(),
  userMessageId: z.string(),
  assistantMessageId: z.string().nullable(),
  status: z.enum(['queued', 'streaming', 'completed', 'failed', 'cancelled']),
  errorCode: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export const draftSchema: z.ZodType<Draft> = z.object({
  id: z.string(),
  question: z.string(),
  intent: z.enum(['send', 'restore']),
  status: z.enum(['pending', 'sent']),
  expiresAt: z.string(),
  delivery: z
    .object({ sessionId: z.string(), userMessageId: z.string(), generationId: z.string() })
    .nullable(),
})
export const chatRequestSchema = z.union([
  z.object({ sessionId: z.string().optional(), userMessage: z.string().trim().min(1).max(10000) }),
  z.object({ draftId: z.string() }),
  z.object({ sessionId: z.string(), retryOfGenerationId: z.string() }),
])
export type ChatRequest = z.infer<typeof chatRequestSchema>
export const pendingSchema = z.object({ key: z.string().uuid(), body: chatRequestSchema })
export type PendingRequest = z.infer<typeof pendingSchema>
export const streamEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal('accepted'),
    data: z.object({ sessionId: z.string(), generationId: z.string(), userMessageId: z.string() }),
  }),
  z.object({
    event: z.literal('delta'),
    data: z.object({
      generationId: z.string(),
      seq: z.number().int().positive(),
      text: z.string(),
    }),
  }),
  z.object({
    event: z.literal('completed'),
    data: z.object({
      generationId: z.string(),
      assistantMessageId: z.string(),
      extractionId: z.string().nullable(),
    }),
  }),
  z.object({
    event: z.literal('failed'),
    data: z.object({ generationId: z.string(), code: z.string(), message: z.string() }),
  }),
  z.object({ event: z.literal('cancelled'), data: z.object({ generationId: z.string() }) }),
])
export type StreamEvent = z.infer<typeof streamEventSchema>
export type Page<T> = { data: T[]; page: { nextCursor: string | null } }
export const pageSchema = <T>(item: z.ZodType<T>) =>
  z.object({ data: z.array(item), page: z.object({ nextCursor: z.string().nullable() }) })
export interface ChatAdapter {
  sessions(cursor?: string, signal?: AbortSignal): Promise<Page<Session>>
  session(id: string, signal?: AbortSignal): Promise<Session>
  rename(id: string, title: string): Promise<Session>
  remove(id: string): Promise<void>
  messages(id: string, cursor?: string, signal?: AbortSignal): Promise<Page<Message>>
  generation(id: string, signal?: AbortSignal): Promise<Generation>
  cancel(id: string): Promise<Generation>
  draft(signal?: AbortSignal): Promise<Draft | null>
  send(
    request: PendingRequest,
    onEvent: (event: StreamEvent) => void,
    signal: AbortSignal
  ): Promise<Generation | null>
}
