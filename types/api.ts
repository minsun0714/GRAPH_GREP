// API_SPEC §3 공통 DTO. DB 테이블과 1:1 대응하지 않음.

export type Session = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  activeGenerationId: string | null
  lastGenerationId: string | null  // 새로고침 후 재시도용
}

export type Message = {
  id: string
  sessionId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}

export type GenerationStatus = 'queued' | 'streaming' | 'completed' | 'failed' | 'cancelled'

export type Generation = {
  id: string
  sessionId: string
  userMessageId: string
  assistantMessageId: string | null
  status: GenerationStatus
  errorCode: string | null
  createdAt: string
  updatedAt: string
}

export type Draft = {
  id: string
  question: string
  intent: 'send' | 'restore'
  status: 'pending' | 'sent'
  expiresAt: string
  delivery: { sessionId: string; userMessageId: string; generationId: string } | null
}

// 제품 전용 SSE 이벤트 (AI SDK UIMessageStream과 다른 포맷)
export type SseAccepted = {
  sessionId: string
  generationId: string
  userMessageId: string
}

export type SseDelta = {
  generationId: string
  seq: number
  text: string
}

// extractionId: ③ 단계에서는 항상 null. ④ 그래프 추출 구현 후 채워짐.
export type SseCompleted = {
  generationId: string
  assistantMessageId: string
  extractionId: string | null
}

export type SseFailed = {
  generationId: string
  code: string
  message: string
}

export type SseCancelled = {
  generationId: string
}
